import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

async function hasValidDocumentSignature(file: File, extension: string) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const ascii = (start: number, value: string) =>
    value.split("").every((character, index) => bytes[start + index] === character.charCodeAt(0));

  switch (extension) {
    case "pdf":
      return bytes.length >= 5 && ascii(0, "%PDF-");
    case "jpg":
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "png":
      return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
    case "webp":
      return bytes.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP");
    default:
      return false;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !["buyer", "seller"].includes(user.role)) {
    return NextResponse.json({ error: "Sign in to upload business documents." }, { status: 403 });
  }

  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({
      error: "Private document storage is not configured. Set R2_PRIVATE_BUCKET_NAME and the R2 credentials in Render before uploading business documents."
    }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a document and try again." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "A document file is required." }, { status: 400 });
  const extension = ALLOWED_TYPES[file.type];
  if (!extension) return NextResponse.json({ error: "Upload a PDF, JPEG, PNG or WebP document." }, { status: 415 });
  if (file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) return NextResponse.json({ error: "Each document must be smaller than 10 MB." }, { status: 413 });
  if (!(await hasValidDocumentSignature(file, extension))) {
    return NextResponse.json({ error: "The file contents do not match the declared document type. Upload a valid PDF, JPEG, PNG or WebP file." }, { status: 415 });
  }

  const key = "business-documents/" + user._id.toString() + "/" + randomUUID() + "." + extension;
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
      Metadata: { uploadedBy: user._id.toString(), originalName: file.name.slice(0, 120) }
    }));
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    await db.collection("seller_profiles").updateOne(
      { userId: user._id },
      { $setOnInsert: { userId: user._id, createdAt: new Date() }, $addToSet: { businessDocumentKeys: key }, $set: { updatedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, key }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Private document upload failed. Check the private R2 bucket and credentials." }, { status: 502 });
  } finally {
    client.destroy();
  }
}
