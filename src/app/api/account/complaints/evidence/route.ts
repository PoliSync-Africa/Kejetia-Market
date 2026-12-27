import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";
import { complaintEvidencePrefix } from "@/lib/kejetia-assist-rules.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024;

async function readBounded(request: Request, maxBytes: number): Promise<Buffer | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel().catch(() => undefined); return null; }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks, total);
}

/**
 * A receipt or screenshot attached to a complaint. Stored in private storage
 * under the reporter's own folder; only the Super Admin reviewing the complaint
 * can open it. The complaint itself is sent separately with the returned key.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to attach evidence." }, { status: 401, headers: NO_STORE });
  if (user.role !== "buyer" && user.role !== "seller") return NextResponse.json({ error: "Complaints are for buyer and vendor accounts." }, { status: 403, headers: NO_STORE });
  const declared = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return NextResponse.json({ error: "Each photo must be 15 MB or smaller." }, { status: 413, headers: NO_STORE });
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({ error: "Photos cannot be attached right now. Send the complaint without a photo and describe the evidence in words." }, { status: 503, headers: NO_STORE });
  }
  const db = await getDatabase();
  const allowed = await consumeAuthRateLimit(db, "complaint-evidence-upload:" + user._id.toString(), 12, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "You have attached many photos this hour. Try again later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });

  const raw = await readBounded(request, MAX_BODY_BYTES);
  if (!raw) return NextResponse.json({ error: "Each photo must be 15 MB or smaller." }, { status: 413, headers: NO_STORE });
  let file: FormDataEntryValue | null = null;
  try {
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    file = (await new Request(request.url, { method: "POST", headers, body: raw as unknown as BodyInit }).formData()).get("file");
  } catch { file = null; }
  if (!(file instanceof File) || file.size <= 0) return NextResponse.json({ error: "Choose a photo or screenshot to attach." }, { status: 400, headers: NO_STORE });

  let image;
  try {
    image = await normalizeImageBuffer(Buffer.from(await file.arrayBuffer()), "document");
  } catch (error) {
    const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
    return NextResponse.json({ error: tooLarge ? "Each photo must be 15 MB or smaller." : "Attach a clear photo or screenshot (JPG, PNG or WebP)." }, { status: tooLarge ? 413 : 415, headers: NO_STORE });
  }
  if (!["webp", "jpg", "png"].includes(image.extension)) return NextResponse.json({ error: "Attach a clear photo or screenshot (JPG, PNG or WebP)." }, { status: 415, headers: NO_STORE });
  const key = complaintEvidencePrefix(user._id.toString()) + randomUUID() + "." + image.extension;
  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: new Uint8Array(image.buffer), ContentType: image.contentType, Metadata: { uploadedBy: user._id.toString(), purpose: "complaint-evidence" } }));
  } catch {
    return NextResponse.json({ error: "The photo could not be saved. Try again, or send the complaint without it." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
  return NextResponse.json({ ok: true, key }, { status: 201, headers: NO_STORE });
}
