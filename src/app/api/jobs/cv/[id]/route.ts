import { NextResponse } from "next/server";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
type Context = { params: Promise<{ id: string }> };

function config() {
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return null;
  return { bucket, endpoint, accessKeyId, secretAccessKey };
}

async function streamPrivateCv(id: string, reason?: string) {
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "CV not found." }, { status: 404, headers: NO_STORE });
  const user = await getCurrentUser();
  const admin = user ? null : await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!user && !admin) return NextResponse.json({ error: "Authenticated account or recent-MFA Super Admin access is required." }, { status: 403, headers: NO_STORE });
  if (admin && (!reason || reason.trim().length < 10 || reason.trim().length > 500)) {
    return NextResponse.json({ error: "Super Admin CV access requires a reason of 10–500 characters." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const fileId = new ObjectId(id);
  const file = await db.collection("job_cv_files").findOne({ _id: fileId, deletedAt: { $exists: false } });
  if (!file) return NextResponse.json({ error: "CV not found." }, { status: 404, headers: NO_STORE });

  if (admin) {
    try {
      await db.collection("admin_private_record_access_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "private_record_access_attempt",
        recordType: "job_cv_file", recordId: fileId, targetUserId: file.ownerId,
        reason: reason!.trim().slice(0, 500), outcome: "authorized", createdAt: new Date()
      });
    } catch {
      return NextResponse.json({ error: "CV access could not be audited; no file content was returned." }, { status: 503, headers: NO_STORE });
    }
  } else if (String(file.ownerId) === String(user!._id)) {
    try {
      await db.collection("job_application_access_log").insertOne({
        actorId: user!._id, actorType: "job_seeker", action: "own_cv_downloaded",
        cvFileId: fileId, createdAt: new Date()
      });
    } catch {
      return NextResponse.json({ error: "CV access could not be audited; no file content was returned." }, { status: 503, headers: NO_STORE });
    }
  } else {
    const application = await db.collection("job_applications").findOne({
      vacancyOwnerId: user!._id, applicantId: file.ownerId, "applicantProfile.cvFileId": fileId
    }, { projection: { _id: 1, vacancyId: 1 } });
    if (!application) return NextResponse.json({ error: "You are not authorised to access this CV." }, { status: 403, headers: NO_STORE });
    try {
      await db.collection("job_application_access_log").insertOne({
        actorId: user!._id, actorType: "hirer", action: "applicant_cv_downloaded",
        cvFileId: fileId, applicationId: application._id, vacancyId: application.vacancyId,
        applicantId: file.ownerId, createdAt: new Date()
      });
    } catch {
      return NextResponse.json({ error: "CV access could not be audited; no file content was returned." }, { status: 503, headers: NO_STORE });
    }
  }

  const storage = config();
  if (!storage) return NextResponse.json({ error: "Private document storage is not configured." }, { status: 503, headers: NO_STORE });
  const client = new S3Client({ region: "auto", endpoint: storage.endpoint, credentials: { accessKeyId: storage.accessKeyId, secretAccessKey: storage.secretAccessKey } });
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: storage.bucket, Key: String(file.storageKey) }));
    if (!object.Body) return NextResponse.json({ error: "CV file is unavailable." }, { status: 404, headers: NO_STORE });
    if (admin) {
      try {
        await db.collection("admin_private_record_access_log").insertOne({
          actorId: admin._id, actorType: "super_admin", action: "private_record_viewed",
          recordType: "job_cv_file", recordId: fileId, targetUserId: file.ownerId,
          reason: reason!.trim().slice(0, 500), outcome: "success", createdAt: new Date()
        });
      } catch {
        try { await object.Body.transformToWebStream().cancel(); } catch { /* Do not return file bytes without the success audit record. */ }
        return NextResponse.json({ error: "CV access could not be audited; no file content was returned." }, { status: 503, headers: NO_STORE });
      }
    }
    const filename = String(file.originalFilename || "cv").replace(/[\r\n"]/g, "").slice(0, 120);
    return new Response(object.Body.transformToWebStream(), {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": String(file.contentType || "application/octet-stream"),
        "Content-Disposition": 'attachment; filename="' + filename.replace(/[^\x20-\x7E]/g, "_") + '"',
        "Content-Length": String(file.size || object.ContentLength || "")
      }
    });
  } catch {
    return NextResponse.json({ error: "The private CV could not be retrieved." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
}

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  return streamPrivateCv(id);
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide an access reason." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason : "";
  return streamPrivateCv(id, reason);
}
