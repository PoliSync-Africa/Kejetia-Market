import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif"
};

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
  if (!extension) return NextResponse.json({ error: "Use a JPEG, PNG, WebP, AVIF or GIF image." }, { status: 415 });
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Each image must be smaller than 10 MB." }, { status: 413 });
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
