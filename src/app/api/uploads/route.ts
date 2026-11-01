import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_FORMATS = "JPEG/JPG (.jpg, .jpeg), PNG (.png), WebP (.webp), AVIF (.avif), GIF (.gif), BMP (.bmp), and ICO (.ico)";
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/x-ms-bmp": "bmp",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico"
};

async function hasValidImageSignature(file: File, extension: string) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const ascii = (start: number, value: string) =>
    value.split("").every((character, index) => bytes[start + index] === character.charCodeAt(0));

  switch (extension) {
    case "jpg":
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "png":
      return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
    case "webp":
      return bytes.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP");
    case "gif":
      return bytes.length >= 6 && (ascii(0, "GIF87a") || ascii(0, "GIF89a"));
    case "avif":
      return bytes.length >= 12 && ascii(4, "ftyp") && (ascii(8, "avif") || ascii(8, "avis"));
    case "bmp":
      return bytes.length >= 14 && ascii(0, "BM");
    case "ico":
      return bytes.length >= 6 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00;
    default:
      return false;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "seller") {
    return NextResponse.json({ error: "Sign in with a seller account to upload product images." }, { status: 403 });
  }
  if (user.role === "seller" && user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Seller approval is required before uploading product images." }, { status: 403 });
  }

  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const publicUrl = process.env.R2_PUBLIC_URL;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !endpoint || !publicUrl || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({
      error: "R2 storage is not fully configured. Add R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY to the Render environment."
    }, { status: 503 });
  }

  // Reject oversized multipart requests before parsing them into memory.
  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "The upload request is too large. Each image must be smaller than 10 MB." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Select an image file and try again." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Image file is required." }, { status: 400 });
  const extension = ALLOWED_TYPES[file.type];
  if (!extension) return NextResponse.json({ error: `Unsupported image format. Accepted formats: ${ACCEPTED_IMAGE_FORMATS}. Maximum file size: 10 MB.` }, { status: 415 });
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Each image must be smaller than 10 MB." }, { status: 413 });
  }
  if (!(await hasValidImageSignature(file, extension))) {
    return NextResponse.json({ error: `The file contents do not match its declared image type. Please upload a valid image in one of these formats: ${ACCEPTED_IMAGE_FORMATS}. Maximum file size: 10 MB.` }, { status: 415 });
  }

  const key = `products/${user._id.toString()}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey }
  });

  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: Buffer.from(await file.arrayBuffer()),
      ContentType: file.type,
      CacheControl: "public, max-age=31536000, immutable",
      Metadata: { uploadedBy: user._id.toString(), originalName: file.name.slice(0, 120) }
    }));
    const base = publicUrl.replace(/\/+$/, "");
    return NextResponse.json({ url: `${base}/${key.split("/").map(encodeURIComponent).join("/")}`, key }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Image upload failed. Check the R2 credentials and bucket permissions." }, { status: 502 });
  } finally {
    client.destroy();
  }
}
