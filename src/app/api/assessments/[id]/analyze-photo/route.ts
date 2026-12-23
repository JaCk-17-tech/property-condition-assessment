import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ALLOWED_FIELD_KEYS,
  photoAnalysisSchema,
} from "@/lib/ai/inspection-schema";
import { ASSESSMENT_CONFIG } from "@/lib/config/assessment";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  photoId: z.string().uuid(),
});

const SYSTEM_PROMPT = `You are an assistant helping a property inspector draft condition notes from a single site photo.
Rules:
1. Report ONLY what is clearly visible in this photo. Never guess or invent unseen items.
2. Output valid JSON matching this exact shape:
{
  "photo_summary": "1-2 sentence summary of what this photo shows",
  "observations": [
    {
      "field_key": one of [${ALLOWED_FIELD_KEYS.join(", ")}],
      "value": "concise factual observation",
      "confidence": number between 0 and 1,
      "source_type": "visual" or "ai_inference"
    }
  ]
}
3. Use "visual" for directly observed materials/defects and "ai_inference" for probable causes/conditions.
4. Keep confidence below 0.7 if lighting, distance, or obstruction limits certainty.`;

function isQuotaError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit")
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: assessmentId } = await context.params;
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        error: "GEMINI_API_KEY is not configured on the server.",
        code: "MISSING_API_KEY",
      },
      { status: 503 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedBody = requestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid photoId" }, { status: 400 });
  }

  const { photoId } = parsedBody.data;

  const { data: photo, error: photoErr } = await supabase
    .from("assessment_photos")
    .select("id, storage_path, mime_type, original_filename")
    .eq("id", photoId)
    .eq("assessment_id", assessmentId)
    .single();

  if (photoErr || !photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  await supabase
    .from("assessment_photos")
    .update({ analysis_status: "processing", error_message: null })
    .eq("id", photo.id);

  try {
    const { data: fileBlob, error: downloadErr } = await supabase.storage
      .from(ASSESSMENT_CONFIG.STORAGE_BUCKET)
      .download(photo.storage_path);

    if (downloadErr || !fileBlob) {
      throw new Error(
        downloadErr?.message ?? "Could not download photo from Storage."
      );
    }

    const arrayBuffer = await fileBlob.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    const ai = new GoogleGenAI({ apiKey });
    let validated = null;
    let lastError = "Model returned invalid JSON.";

    // Attempt analysis with 1 retry if JSON parsing or Zod validation fails.
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
        contents: [
          {
            role: "user",
            parts: [
              { text: SYSTEM_PROMPT },
              {
                inlineData: {
                  mimeType: photo.mime_type || "image/jpeg",
                  data: base64Data,
                },
              },
            ],
          },
        ],
      });

      const rawText = response.text?.trim() ?? "";
      try {
        const json = JSON.parse(rawText);
        const check = photoAnalysisSchema.safeParse(json);
        if (check.success) {
          validated = check.data;
          break;
        }
        lastError = check.error.issues[0]?.message ?? "Schema validation failed.";
      } catch {
        lastError = "Gemini response was not valid JSON.";
      }
    }

    if (!validated) {
      await supabase
        .from("assessment_photos")
        .update({ analysis_status: "failed", error_message: lastError })
        .eq("id", photo.id);

      return NextResponse.json(
        { error: lastError, code: "VALIDATION_FAILED", photoId: photo.id },
        { status: 422 }
      );
    }

    await supabase
      .from("assessment_photos")
      .update({
        analysis_status: "done",
        ai_raw_json: validated,
        error_message: null,
      })
      .eq("id", photo.id);

    return NextResponse.json({
      photoId: photo.id,
      analysis_status: "done",
      result: validated,
    });
  } catch (err) {
    const quota = isQuotaError(err);
    const message = quota
      ? "Gemini API quota exceeded. Wait a moment and retry remaining photos."
      : err instanceof Error
        ? err.message
        : "Analysis failed.";

    await supabase
      .from("assessment_photos")
      .update({ analysis_status: "failed", error_message: message })
      .eq("id", photo.id);

    return NextResponse.json(
      {
        error: message,
        code: quota ? "QUOTA_EXCEEDED" : "ANALYSIS_FAILED",
        photoId: photo.id,
      },
      { status: quota ? 429 : 500 }
    );
  }
}
