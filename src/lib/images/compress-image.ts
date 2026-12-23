import { ASSESSMENT_CONFIG } from "@/lib/config/assessment";

export interface CompressedImageResult {
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Validates that a File is a decodable browser image, resizes it to fit within
 * MAX_IMAGE_DIMENSION_PX, and encodes it as a JPEG Blob.
 */
export async function compressImageFile(
  file: File
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error(`"${file.name}" is not a supported image file.`);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error(`"${file.name}" could not be decoded as an image.`));
      element.src = objectUrl;
    });

    const maxDim = ASSESSMENT_CONFIG.MAX_IMAGE_DIMENSION_PX;
    let { width, height } = img;

    if (width <= 0 || height <= 0) {
      throw new Error(`"${file.name}" has invalid image dimensions.`);
    }

    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser canvas is unavailable for image compression.");
    }

    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", ASSESSMENT_CONFIG.JPEG_QUALITY)
    );

    if (!blob) {
      throw new Error(`Failed to compress "${file.name}".`);
    }

    if (blob.size > ASSESSMENT_CONFIG.MAX_COMPRESSED_BYTES) {
      throw new Error(
        `"${file.name}" is still too large after compression (${Math.round(blob.size / 1024)} KB).`
      );
    }

    return { blob, width, height, sizeBytes: blob.size };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
