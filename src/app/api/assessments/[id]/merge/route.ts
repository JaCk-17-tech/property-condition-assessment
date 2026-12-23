import { NextResponse } from "next/server";
import { mergePhotoAnalyses } from "@/lib/ai/inspection-schema";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: assessmentId } = await context.params;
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

  const { data: photos, error: photosErr } = await supabase
    .from("assessment_photos")
    .select("id, analysis_status, ai_raw_json")
    .eq("assessment_id", assessmentId);

  if (photosErr) {
    return NextResponse.json({ error: photosErr.message }, { status: 500 });
  }

  const allPhotos = photos ?? [];
  const donePhotos = allPhotos.filter((p) => p.analysis_status === "done");

  if (donePhotos.length === 0) {
    return NextResponse.json(
      { error: "No analyzed photos available to merge." },
      { status: 400 }
    );
  }

  const mergedFields = mergePhotoAnalyses(donePhotos);

  const upsertRows = mergedFields.map((field) => ({
    assessment_id: assessmentId,
    user_id: user.id,
    section: field.section,
    field_key: field.field_key,
    value: field.value,
    confidence: field.confidence,
    source_photo_ids: field.source_photo_ids,
    source_type: field.source_type,
    needs_verification: field.needs_verification,
  }));

  const { error: upsertErr } = await supabase
    .from("assessment_fields")
    .upsert(upsertRows, { onConflict: "assessment_id,field_key" });

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  const auditRows = mergedFields.map((field) => ({
    assessment_id: assessmentId,
    user_id: user.id,
    record_type: "ai_suggestion" as const,
    field_key: field.field_key,
    new_value: field.value,
    confidence: field.confidence,
    source_photo_ids: field.source_photo_ids,
    source_type: field.source_type,
  }));

  await supabase.from("assessment_audit_log").insert(auditRows);

  await supabase
    .from("assessments")
    .update({ status: "in_review" })
    .eq("id", assessmentId);

  return NextResponse.json({
    fields: mergedFields,
    analyzedCount: donePhotos.length,
    totalCount: allPhotos.length,
  });
}
