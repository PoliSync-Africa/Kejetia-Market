"use client";

export type ClientImagePreset = "product" | "profile" | "campaign" | "document";
export const MAX_CLIENT_IMAGE_BYTES = 15 * 1024 * 1024;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This browser could not decode the selected photo."));
    image.src = url;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Your browser could not convert this photo.")),
      type,
      quality
    );
  });
}

/**
 * Browser fallback for formats the server's installed image decoder cannot read.
 * The server still re-decodes and normalizes every file before saving it.
 */
export async function prepareImageFileForUpload(file: File, preset: ClientImagePreset): Promise<File> {
  if (file.size <= 0 || file.size > MAX_CLIENT_IMAGE_BYTES) {
    throw new Error("Choose an image file smaller than 15 MB.");
  }
  if (file.type.toLowerCase() === "image/svg+xml") {
    throw new Error("SVG/vector files are not accepted as photos. Choose a raster image instead.");
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight || sourceWidth * sourceHeight > 60_000_000) {
      throw new Error("This photo has invalid or excessively large dimensions.");
    }

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");

    if (preset === "profile") {
      const cropSize = Math.min(sourceWidth, sourceHeight);
      const sourceX = (sourceWidth - cropSize) / 2;
      const sourceY = (sourceHeight - cropSize) / 2;
      canvas.width = 512;
      canvas.height = 512;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, sourceX, sourceY, cropSize, cropSize, 0, 0, 512, 512);
    } else {
      const maxWidth = preset === "campaign" ? 1920 : 2400;
      const maxHeight = preset === "campaign" ? 1600 : 2400;
      const scale = Math.min(1, maxWidth / sourceWidth, maxHeight / sourceHeight);
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    }

    const outputType = preset === "profile" ? "image/jpeg" : "image/webp";
    const outputQuality = preset === "profile" ? 0.85 : preset === "document" ? 0.88 : 0.83;
    const blob = await canvasBlob(canvas, outputType, outputQuality);
    const extension = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
    const basename = file.name.replace(/\.[^.]+$/, "").slice(0, 100) || "image";
    return new File([blob], `${basename}.${extension}`, {
      type: blob.type || outputType,
      lastModified: Date.now()
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
