import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 1024 * 1024;

function storageConfig() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !endpoint || !accessKeyId || !secretAccessKey) return null;
  return { bucket, endpoint, accessKeyId, secretAccessKey };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before uploading a CV." }, { status: 401, headers: NO_STORE });
  const config = storageConfig();
  if (!config) return NextResponse.json({ error: "Private document storage is not configured." }, { status: 503, headers: NO_STORE });

  const contentLength = Number(request.headers.get("content-length") || Number.NaN);
  if (Number.isFinite(contentLength) && (contentLength < 0 || contentLength > MAX_REQUEST_BYTES)) {
    return NextResponse.json({ error: "CV files must be 5 MB or smaller." }, { status: 413, headers: NO_STORE });
  }
  const reader = request.body?.getReader();
  if (!reader) return NextResponse.json({ error: "Choose a PDF or DOCX CV file." }, { status: 400, headers: NO_STORE });
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return NextResponse.json({ error: "CV files must be 5 MB or smaller." }, { status: 413, headers: NO_STORE });
      }
      chunks.push(value);
    }
  } catch {
    return NextResponse.json({ error: "CV upload could not be read. Please retry." }, { status: 400, headers: NO_STORE });
  } finally { reader.releaseLock(); }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  let form: FormData;
  try {
    form = await new Request(request.url, { method: "POST", headers: request.headers, body }).formData();
  } catch {
    return NextResponse.json({ error: "Choose a valid PDF or DOCX CV file." }, { status: 400, headers: NO_STORE });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "CV files must be between 1 byte and 5 MB." }, { status: 413, headers: NO_STORE });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const pdf = file.type === "application/pdf" && file.name.toLowerCase().endsWith(".pdf") && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  const docx = file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && file.name.toLowerCase().endsWith(".docx") &&
    bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!pdf && !docx) return NextResponse.json({ error: "Only valid PDF or DOCX files are accepted." }, { status: 415, headers: NO_STORE });

  const db = await getDatabase();
  const now = new Date();
  const count = await db.collection("job_cv_files").countDocuments({ ownerId: user._id, deletedAt: { $exists: false } });
  if (count >= 20) return NextResponse.json({ error: "You have reached the 20-CV file limit. Contact support if you need help managing older files." }, { status: 409, headers: NO_STORE });

  const extension = pdf ? "pdf" : "docx";
  const contentType = pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const key = "job-cvs/" + user._id.toString() + "/" + randomUUID() + "." + extension;
  const client = new S3Client({ region: "auto", endpoint: config.endpoint, credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } });
  let objectStored = false;
  try {
    await client.send(new PutObjectCommand({
      Bucket: config.bucket, Key: key, Body: bytes, ContentType: contentType,
      ContentDisposition: "attachment", CacheControl: "private, no-store",
      Metadata: { uploadedBy: user._id.toString(), sourceFilename: file.name.replace(/[\r\n"]/g, "").slice(0, 120), privateDocument: "true" }
    }));
    objectStored = true;
    const record = {
      ownerId: user._id, storageKey: key, originalFilename: file.name.replace(/[\r\n"]/g, "").slice(0, 120) || ("cv." + extension),
      contentType, size: file.size, createdAt: now, updatedAt: now
    };
    const inserted = await db.collection("job_cv_files").insertOne(record);
    return NextResponse.json({ ok: true, fileId: inserted.insertedId.toString(), filename: record.originalFilename, size: record.size }, { status: 201, headers: NO_STORE });
  } catch {
    if (objectStored) { try { await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key })); } catch { /* Private orphan cleanup is best-effort. */ } }
    return NextResponse.json({ error: "The private CV could not be saved. No public file link was created." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
}
