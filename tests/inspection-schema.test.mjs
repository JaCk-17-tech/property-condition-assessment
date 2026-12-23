import assert from "node:assert/strict";
import test from "node:test";
import {
  LOW_CONFIDENCE_THRESHOLD,
  mergePhotoAnalyses,
  photoAnalysisSchema,
} from "../src/lib/ai/inspection-schema.ts";

test("photoAnalysisSchema validates structured Gemini output", () => {
  const valid = photoAnalysisSchema.safeParse({
    photo_summary: "Exterior front elevation showing asphalt shingle roof.",
    observations: [
      {
        field_key: "roof_covering",
        value: "Architectural asphalt shingles appear intact.",
        confidence: 0.91,
        source_type: "visual",
      },
    ],
  });
  assert.equal(valid.success, true);

  const invalid = photoAnalysisSchema.safeParse({
    photo_summary: "Missing observations array",
    observations: [{ field_key: "unknown_key", value: "x", confidence: 2 }],
  });
  assert.equal(invalid.success, false);
});

test("mergePhotoAnalyses marks unseen fields Unknown and flags low confidence", () => {
  const merged = mergePhotoAnalyses([
    {
      id: "11111111-1111-4111-8111-111111111111",
      ai_raw_json: {
        photo_summary: "Roof photo",
        observations: [
          {
            field_key: "roof_covering",
            value: "Asphalt shingles in good condition.",
            confidence: 0.88,
            source_type: "visual",
          },
          {
            field_key: "foundation_grading",
            value: "Possible minor hairline crack near corner.",
            confidence: 0.52,
            source_type: "ai_inference",
          },
        ],
      },
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      ai_raw_json: {
        photo_summary: "Closer roof photo",
        observations: [
          {
            field_key: "roof_covering",
            value: "Asphalt shingles with intact ridge cap.",
            confidence: 0.94,
            source_type: "visual",
          },
        ],
      },
    },
  ]);

  const roof = merged.find((f) => f.field_key === "roof_covering");
  assert.ok(roof);
  assert.equal(roof.confidence, 0.94);
  assert.equal(roof.needs_verification, false);
  assert.equal(roof.source_photo_ids.length, 2);

  const foundation = merged.find((f) => f.field_key === "foundation_grading");
  assert.ok(foundation);
  assert.ok(foundation.confidence < LOW_CONFIDENCE_THRESHOLD);
  assert.equal(foundation.needs_verification, true);

  const electrical = merged.find((f) => f.field_key === "electrical_utility");
  assert.ok(electrical);
  assert.equal(electrical.value, "Unknown");
  assert.equal(electrical.confidence, 0);
  assert.equal(electrical.needs_verification, true);
  assert.equal(electrical.source_photo_ids.length, 0);
});
