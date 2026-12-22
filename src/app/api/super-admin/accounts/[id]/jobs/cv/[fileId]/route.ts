import { NextResponse } from "next/server";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };

export async function POST(request: Request, context: { params: Promise<{ id: string; fileId: string }> }) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const { id, fileId } = await context.params;
  if (!ObjectId.isValid(id) || !ObjectId.isValid(fileId)) return NextResponse.json({ error: "Account or CV not found." }, { status: 404, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a reason for accessing this private CV." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 500) : "";
  if (reason.length < 10) return NextResponse.json({ error: "Provide a clear access reason of at least 10 characters." }, { status: 400, headers: NO_STORE });

  const targetUserId = new ObjectId(id);
  const db = await getDatabase();
  const account = await db.collection("users").findOne({ _id: targetUserId }, { projection: { _id: 1 } });
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404, headers: NO_STORE });
  const file = await db.collection("job_cv_files").findOne({ _id: new ObjectId(fileId), ownerId: targetUserId, status: "active" });
  if (!file || typeof file.objectKey !== "string") return NextResponse.json({ error: "Private CV not found for this account." }, { status: 404, headers: NO_STORE });

  try {
    await db.collection("admin_private_record_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "private_record_viewed",
      recordType: "jobs_careers_cv_file",
      targetUserId,
      targetRecordId: file._id,
      reason,
      resultCount: 1,
      outcome: "success",
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Private-record access logging is unavailable; no CV bytes were returned." }, { status: 503, headers: NO_STORE });
  }

  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return NextResponse.json({ error: "Private file storage is not configured." }, { status: 503, headers: NO_STORE });
  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: file.objectKey }));
    if (!object.Body) return NextResponse.json({ error: "The private CV file is unavailable." }, { status: 404, headers: NO_STORE });
    const bytes = await object.Body.transformToByteArray();
    if (bytes.byteLength > 10 * 1024 * 1024) return NextResponse.json({ error: "The stored CV exceeds the supported download limit." }, { status: 413, headers: NO_STORE });
    const fileName = String(file.fileName || "candidate-cv").replace(/[\r\n"\\]/g, "_").slice(0, 120);
    return new Response(bytes, {
      headers: {
        ...NO_STORE,
        "Content-Type": file.contentType === "application/pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": "attachment; filename=\"" + fileName + "\"",
        "Content-Length": String(bytes.byteLength)
      }
    });
  } catch {
    return NextResponse.json({ error: "The private CV file could not be retrieved." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
}
