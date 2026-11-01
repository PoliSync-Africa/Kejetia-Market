import sharp, { type Metadata } from "sharp";

export const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_DATA_URL_CHARS = 21_000_000;
const MAX_IMAGE_PIXELS = 60_000_000;

export type ImageProcessingPreset = "product" | "profile" | "campaign" | "document";
type ImageProcessingCode = "too_large" | "invalid" | "unsupported";

export class ImageProcessingError extends Error {
  constructor(readonly code: ImageProcessingCode, message: string) {
    super(message);
    this.name = "ImageProcessingError";
  }
}

export type NormalizedImage = {
  buffer: Buffer;
  contentType: "image/jpeg" | "image/webp";
  extension: "jpg" | "webp";
  sourceFormat: string;
  width: number;
  height: number;
};

// Vector SVG and non-image content are intentionally excluded. Raster images are
// decoded from their actual bytes, not trusted from the browser's MIME declaration.
const DECODABLE_RASTER_FORMATS = new Set([
  "jpeg", "png", "webp", "gif", "avif", "heif", "tiff", "bmp", "jxl", "jp2"
]);

export async function normalizeImageBuffer(
  input: Buffer | Uint8Array,
  preset: ImageProcessingPreset
): Promise<NormalizedImage> {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (!bytes.length) throw new ImageProcessingError("invalid", "The image file is empty.");
  if (bytes.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new ImageProcessingError("too_large", "Image files must be 15 MB or smaller.");
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_IMAGE_PIXELS,
      pages: 1
    }).metadata();
  } catch {
    throw new ImageProcessingError("unsupported", "This file could not be decoded as a supported raster image.");
  }

  if (!metadata.format || !DECODABLE_RASTER_FORMATS.has(metadata.format)) {
    throw new ImageProcessingError("unsupported", "This image format cannot be converted safely.");
  }
  if (!metadata.width || !metadata.height ||
      metadata.width < 1 || metadata.height < 1 ||
      metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
    throw new ImageProcessingError("invalid", "The image dimensions are invalid or too large to process safely.");
  }

  const createPipeline = () => sharp(bytes, {
    failOn: "error",
    limitInputPixels: MAX_IMAGE_PIXELS,
    pages: 1
  }).rotate();

  try {
    if (preset === "profile") {
      const result = await createPipeline()
        .resize(512, 512, { fit: "cover", position: "attention", withoutEnlargement: false })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      return {
        buffer: result.data,
        contentType: "image/jpeg",
        extension: "jpg",
        sourceFormat: metadata.format,
        width: result.info.width,
        height: result.info.height
      };
    }

    const dimensions = preset === "campaign"
      ? { width: 1920, height: 1600 }
      : { width: 2400, height: 2400 };
    const quality = preset === "document" ? 88 : preset === "campaign" ? 80 : 83;
    const result = await createPipeline()
      .resize({ ...dimensions, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: result.data,
      contentType: "image/webp",
      extension: "webp",
      sourceFormat: metadata.format,
      width: result.info.width,
      height: result.info.height
    };
  } catch {
    throw new ImageProcessingError("invalid", "The image could not be converted. Try another photo.");
  }
}

export async function normalizeImageDataUrl(
  dataUrl: string,
  preset: ImageProcessingPreset
): Promise<NormalizedImage> {
  if (typeof dataUrl !== "string" || dataUrl.length > MAX_IMAGE_DATA_URL_CHARS) {
    throw new ImageProcessingError("too_large", "The source image must be 15 MB or smaller.");
  }
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(dataUrl);
  if (!match) throw new ImageProcessingError("invalid", "Provide a valid base64-encoded image.");

  const mediaType = match[1].toLowerCase();
  if (!mediaType.startsWith("image/") && mediaType !== "application/octet-stream") {
    throw new ImageProcessingError("unsupported", "The uploaded content is not an image.");
  }

  const encoded = match[2];
  const input = Buffer.from(encoded, "base64");
  if (!input.length || input.toString("base64") !== encoded) {
    throw new ImageProcessingError("invalid", "The encoded image data is invalid.");
  }
  return normalizeImageBuffer(input, preset);
}
