import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getJobExpiryDate } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const ACTIONS = ["approve", "reject", "pause", "close"] as const;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Official vacancy not found." }, { status: 404, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a moderation action and reason." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const action = String(parsed.value.action || "");
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 500) : "";
  if (!(ACTIONS as readonly string[]).includes(action)) return NextResponse.json({ error: "Choose approve, reject, pause or close." }, { status: 400, headers: NO_STORE });
  if (reason.length < 10) return NextResponse.json({ error: "Provide a moderation reason of at least 10 characters." }, { status: 400, headers: NO_STORE });

  const officialIdText = process.env.KEJETIA_OFFICIAL_EMPLOYER_USER_ID || "";
  if (!ObjectId.isValid(officialIdText)) return NextResponse.json({ error: "Official employer identity is not configured." }, { status: 503, headers: NO_STORE });
  const officialOwnerId = new ObjectId(officialIdText);
  const db = await getDatabase();
  const vacancy = await db.collection("job_vacancies").findOne({ _id: new ObjectId(id), isOfficial: true, ownerId: officialOwnerId, paymentStatus: "exempt" });
  if (!vacancy) return NextResponse.json({ error: "Official vacancy not found." }, { status: 404, headers: NO_STORE });
  if (action === "approve" && vacancy.status !== "under_review") return NextResponse.json({ error: "Only an official vacancy under review can be approved." }, { status: 409, headers: NO_STORE });
  if (action === "approve" && vacancy.deadline instanceof Date && vacancy.deadline <= new Date()) return NextResponse.json({ error: "This official vacancy deadline has passed. Update the vacancy and submit it for review again." }, { status: 409, headers: NO_STORE });
  if (action === "reject" && vacancy.status !== "under_review") return NextResponse.json({ error: "Only an official vacancy under review can be rejected." }, { status: 409, headers: NO_STORE });
  if (action === "pause" && vacancy.status !== "published") return NextResponse.json({ error: "Only a published official vacancy can be paused." }, { status: 409, headers: NO_STORE });
  if (action === "close" && !["published", "paused"].includes(String(vacancy.status))) return NextResponse.json({ error: "Only a published or paused official vacancy can be closed." }, { status: 409, headers: NO_STORE });

  const now = new Date();
  const status = action === "approve" ? "published" : action === "reject" ? "rejected" : action === "pause" ? "paused" : "closed";
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const set: Record<string, unknown> = { status, reviewNote: reason, reviewedBy: admin._id, reviewedAt: now, updatedAt: now };
      if (action === "approve") {
        set.publishedAt = now;
        const termExpiry = getJobExpiryDate(now);
        set.expiresAt = vacancy.deadline instanceof Date && vacancy.deadline < termExpiry ? vacancy.deadline : termExpiry;
      }
      const updated = await db.collection("job_vacancies").updateOne(
        { _id: vacancy._id, isOfficial: true, ownerId: officialOwnerId, status: vacancy.status, paymentStatus: "exempt" },
        { $set: set },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("OFFICIAL_JOB_STATE_CHANGED");
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "official_job_vacancy_" + action,
        targetType: "job_vacancy", targetId: vacancy._id, reason, outcome: status, createdAt: now
      }, { session });
      await db.collection("notifications").insertOne({
        recipientId: officialOwnerId,
        type: "official_job_vacancy_moderated",
        title: action === "approve" ? "Official vacancy published" : action === "reject" ? "Official vacancy needs changes" : action === "pause" ? "Official vacancy paused" : "Official vacancy closed",
        message: "“" + String(vacancy.title || "Official vacancy").slice(0, 140) + "” is now " + status.replaceAll("_", " ") + ".",
        read: false,
        createdAt: now,
        metadata: { vacancyId: vacancy._id.toString(), status }
      }, { session });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "OFFICIAL_JOB_STATE_CHANGED") return NextResponse.json({ error: "The vacancy changed in another session. Refresh and retry." }, { status: 409, headers: NO_STORE });
    throw error;
  } finally { await session.endSession(); }
  return NextResponse.json({ ok: true, id, status, paymentStatus: "exempt" }, { headers: NO_STORE });
}
