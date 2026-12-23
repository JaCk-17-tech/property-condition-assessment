import { z } from "zod";

export const LOW_CONFIDENCE_THRESHOLD = 0.7;

export const ASSESSMENT_FIELD_DEFINITIONS = [
  {
    field_key: "roof_covering",
    section: "Exterior & Roof",
    label: "Roof Covering & Condition",
  },
  {
    field_key: "gutters_drainage",
    section: "Exterior & Roof",
    label: "Gutters & Downspouts",
  },
  {
    field_key: "exterior_siding",
    section: "Exterior & Roof",
    label: "Exterior Siding & Cladding",
  },
  {
    field_key: "windows_doors",
    section: "Exterior & Roof",
    label: "Windows & Exterior Doors",
  },
  {
    field_key: "foundation_grading",
    section: "Structure & Site",
    label: "Foundation & Site Grading",
  },
  {
    field_key: "driveway_walkways",
    section: "Structure & Site",
    label: "Driveway & Walkways",
  },
  {
    field_key: "electrical_utility",
    section: "Systems & Utilities",
    label: "Electrical Panel / Utility Meter",
  },
  {
    field_key: "hvac_exterior",
    section: "Systems & Utilities",
    label: "HVAC / Mechanical Equipment",
  },
  {
    field_key: "interior_surfaces",
    section: "Interior & Safety",
    label: "Interior Walls, Ceilings & Floors",
  },
  {
    field_key: "visible_defects_summary",
    section: "Interior & Safety",
    label: "Notable Visible Defects / Hazards",
  },
] as const;

export const ALLOWED_FIELD_KEYS = ASSESSMENT_FIELD_DEFINITIONS.map(
  (f) => f.field_key
) as [string, ...string[]];

export const photoObservationSchema = z.object({
  field_key: z.enum(ALLOWED_FIELD_KEYS),
  value: z.string().trim().min(1).max(600),
  confidence: z.number().min(0).max(1),
  source_type: z.enum(["visual", "ai_inference"]),
});

export const photoAnalysisSchema = z.object({
  photo_summary: z.string().trim().min(1).max(400),
  observations: z.array(photoObservationSchema).max(12),
});

export type PhotoAnalysisResult = z.infer<typeof photoAnalysisSchema>;

export interface MergedAssessmentField {
  section: string;
  field_key: string;
  value: string;
  confidence: number;
  source_photo_ids: string[];
  source_type: "visual" | "ai_inference";
  needs_verification: boolean;
}

/**
 * Deterministically merges per-photo Gemini observations into the canonical
 * assessment field list. Unseen fields are marked "Unknown" (never guessed).
 */
export function mergePhotoAnalyses(
  photos: Array<{ id: string; ai_raw_json: unknown }>
): MergedAssessmentField[] {
  const obsByField = new Map<
    string,
    Array<{
      photoId: string;
      value: string;
      confidence: number;
      source_type: "visual" | "ai_inference";
    }>
  >();

  for (const photo of photos) {
    const parsed = photoAnalysisSchema.safeParse(photo.ai_raw_json);
    if (!parsed.success) continue;

    for (const obs of parsed.data.observations) {
      const normalized = obs.value.trim().toLowerCase();
      if (normalized === "unknown" || normalized === "not visible") {
        continue;
      }
      const list = obsByField.get(obs.field_key) ?? [];
      list.push({
        photoId: photo.id,
        value: obs.value.trim(),
        confidence: obs.confidence,
        source_type: obs.source_type,
      });
      obsByField.set(obs.field_key, list);
    }
  }

  return ASSESSMENT_FIELD_DEFINITIONS.map((def) => {
    const candidates = obsByField.get(def.field_key) ?? [];
    if (candidates.length === 0) {
      return {
        section: def.section,
        field_key: def.field_key,
        value: "Unknown",
        confidence: 0,
        source_photo_ids: [],
        source_type: "visual",
        needs_verification: true,
      };
    }

    // Prefer the highest-confidence observation and cite all contributing photos.
    candidates.sort((a, b) => b.confidence - a.confidence);
    const best = candidates[0];
    const sourcePhotoIds = Array.from(
      new Set(candidates.map((c) => c.photoId))
    );

    return {
      section: def.section,
      field_key: def.field_key,
      value: best.value,
      confidence: Number(best.confidence.toFixed(3)),
      source_photo_ids: sourcePhotoIds,
      source_type: best.source_type,
      needs_verification: best.confidence < LOW_CONFIDENCE_THRESHOLD,
    };
  });
}
