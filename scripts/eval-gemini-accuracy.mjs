import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import {
  ALLOWED_FIELD_KEYS,
  mergePhotoAnalyses,
  photoAnalysisSchema,
} from "../src/lib/ai/inspection-schema.ts";

function loadEnvLocal() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();
const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) {
  console.error("GEMINI_API_KEY is not set in .env.local.");
  process.exit(1);
}

const TEST_CASES = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    file: "demo-photos/roof-shingles.png",
    expectedField: "roof_covering",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    file: "demo-photos/foundation-crack.png",
    expectedField: "foundation_grading",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    file: "demo-photos/driveway-spalling.png",
    expectedField: "driveway_walkways",
  },
];

const PROMPT = `You are evaluating a property inspection photo.
Report ONLY what is visible in the image. Return JSON matching:
{
  "photo_summary": "short summary",
  "observations": [
    {
      "field_key": one of [${ALLOWED_FIELD_KEYS.join(", ")}],
      "value": "factual description",
      "confidence": 0.0 to 1.0,
      "source_type": "visual" or "ai_inference"
    }
  ]
}`;

const ai = new GoogleGenAI({ apiKey });
const analyzed = [];
let matched = 0;

for (const tc of TEST_CASES) {
  const bytes = fs.readFileSync(tc.file);
  try {
    const res = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      config: { responseMimeType: "application/json", temperature: 0.2 },
      contents: [
        {
          role: "user",
          parts: [
            { text: PROMPT },
            {
              inlineData: {
                mimeType: "image/png",
                data: bytes.toString("base64"),
              },
            },
          ],
        },
      ],
    });

    const parsed = photoAnalysisSchema.safeParse(
      JSON.parse(res.text?.trim() ?? "{}")
    );
    if (!parsed.success) {
      console.error(`FAIL ${tc.file}: Zod validation failed`);
      continue;
    }

    const keys = parsed.data.observations.map((o) => o.field_key);
    const hit = keys.includes(tc.expectedField);
    if (hit) matched++;

    console.log(
      `${hit ? "PASS" : "MISS"} ${tc.file} -> observed [${keys.join(", ")}]`
    );
    analyzed.push({ id: tc.id, ai_raw_json: parsed.data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`ERROR ${tc.file}: ${msg}`);
  }
}

const merged = mergePhotoAnalyses(analyzed);
const unseenElectrical = merged.find(
  (f) => f.field_key === "electrical_utility"
);
console.log(
  `Accuracy: ${matched}/${TEST_CASES.length} expected fields detected.`
);
console.log(
  `Unseen field check (electrical_utility): "${unseenElectrical?.value}" (confidence ${unseenElectrical?.confidence})`
);
