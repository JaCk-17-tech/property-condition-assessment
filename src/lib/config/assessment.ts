/**
 * Single source of truth for InspectLens photo upload and analysis limits.
 */
export const ASSESSMENT_CONFIG = {
  MAX_PHOTOS_PER_ASSESSMENT: 12,
  MAX_IMAGE_DIMENSION_PX: 1600,
  JPEG_QUALITY: 0.82,
  MAX_COMPRESSED_BYTES: 2 * 1024 * 1024, // 2 MB
  SIGNED_URL_TTL_SECONDS: 3600, // 1 hour
  STORAGE_BUCKET: "assessment-photos",
} as const;
