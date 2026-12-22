import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BODY_BYTES = MAX_FILE_BYTES + 1024 * 1024;

async function readBounded(request: Request): Promise<Buffer | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) { await reader.cancel().catch(() => undefined); return null; }
      chunks.push(Buffer.from(value));
    }
  } catch { return null; }
  finally { reader.releaseLock(); }
  return Buffer.concat(chunks, total);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your private CVs." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const files = await db.collection("job_cv_files").find(
    { ownerId: user._id, status: "active" },
    { projection: { objectKey: 0, ownerId: 0 } }
  ).sort({ createdAt: -1, _id: -1 }).limit(20).toArray();
  return NextResponse.json({ items: files.map(file => ({ id: file._id.toString(), fileName: file.fileName, contentType: file.contentType, sizeBytes: file.sizeBytes, createdAt: file.createdAt instanceof Date ? file.createdAt.toISOString() : null })) }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload a private CV." }, { status: 401, headers: NO_STORE });
  const declared = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return NextResponse.json({ error: "CV files must be 10 MB or smaller." }, { status: 413, headers: NO_STORE });
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return NextResponse.json({ error: "Private CV storage is not configured. You can continue without attaching a CV." }, { status: 503, headers: NO_STORE });

  const db = await getDatabase();
  const allowed = await consumeAuthRateLimit(db, "jobs-cv-upload:" + user._id.toString(), 10, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "You have uploaded several CVs this hour. Try again later." }, { status: 429, headers: NO_STORE });
  const raw = await readBounded(request);
  if (!raw) return NextResponse.json({ error: "CV files must be 10 MB or smaller." }, { status: 413, headers: NO_STORE });
  let file: FormDataEntryValue | null = null;
  try {
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    file = (await new Request(request.url, { method: "POST", headers, body: raw as unknown as BodyInit }).formData()).get("file");
  } catch { file = null; }
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_FILE_BYTES) return NextResponse.json({ error: "Choose a PDF or DOCX CV no larger than 10 MB." }, { status: 400, headers: NO_STORE });

  const fileName = file.name.replace(/[\/\r\n\0\\]/g, "_").replace(/[^a-zA-Z0-9._ -]/g, "").slice(0, 120);
  const extension = fileName.toLowerCase().endsWith(".pdf") ? "pdf" : fileName.toLowerCase().endsWith(".docx") ? "docx" : "";
  if (!extension) return NextResponse.json({ error: "Only PDF and DOCX CV files are supported." }, { status: 415, headers: NO_STORE });
  const bytes = Buffer.from(await file.arrayBuffer());
  const isPdf = extension === "pdf" && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  const isDocx = extension === "docx" && bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!isPdf && !isDocx) return NextResponse.json({ error: "The file content does not match a supported PDF or DOCX document." }, { status: 415, headers: NO_STORE });

  const id = new ObjectId();
  const key = "jobs-cv/" + user._id.toString() + "/" + randomUUID() + "." + extension;
  const contentType = extension === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket, Key: key, Body: new Uint8Array(bytes), ContentType: contentType,
      Metadata: { ownerid: user._id.toString(), purpose: "private-job-cv", sha256: createHash("sha256").update(bytes).digest("hex") }
    }));
    await db.collection("job_cv_files").insertOne({
      _id: id, ownerId: user._id, objectKey: key, fileName: fileName || ("cv." + extension),
      contentType, sizeBytes: bytes.length, status: "active", createdAt: new Date()
    });
  } catch {
    try { await db.collection("job_cv_files").deleteOne({ _id: id, ownerId: user._id }); } catch {}
    try { await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })); } catch {}
    return NextResponse.json({ error: "The CV could not be saved securely. Try again." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
  return NextResponse.json({ ok: true, file: { id: id.toString(), fileName, sizeBytes: bytes.length, createdAt: new Date().toISOString() } }, { status: 201, headers: NO_STORE });
}
