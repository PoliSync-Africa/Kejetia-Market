import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Each source image must be 15 MB or smaller before automatic conversion." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Select an image file and try again." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Image file is required." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Each source image must be 15 MB or smaller before automatic conversion." }, { status: 413 });
  }
  let normalized;
  try {
    normalized = await normalizeImageBuffer(Buffer.from(await file.arrayBuffer()), "product");
  } catch (error) {
    const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
    return NextResponse.json({
      error: tooLarge
        ? "Each source image must be 15 MB or smaller."
        : "This photo could not be converted. Try a readable raster image; supported input formats are automatically optimized to WebP."
    }, { status: tooLarge ? 413 : 415 });
  }

  const key = `products/${user._id.toString()}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${normalized.extension}`;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey }
  });

  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: normalized.buffer,
      ContentType: normalized.contentType,
      CacheControl: "public, max-age=31536000, immutable",
      Metadata: { uploadedBy: user._id.toString(), originalName: file.name.slice(0, 120), sourceFormat: normalized.sourceFormat }
    }));
    const base = publicUrl.replace(/\/+$/, "");
    return NextResponse.json({ url: `${base}/${key.split("/").map(encodeURIComponent).join("/")}`, key, format: normalized.extension, width: normalized.width, height: normalized.height }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Image upload failed. Check the R2 credentials and bucket permissions." }, { status: 502 });
  } finally {
    client.destroy();
  }
}
