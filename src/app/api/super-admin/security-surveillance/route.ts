import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };
const REVIEW_COLLECTION = "security_incident_reviews";
const MAX_EVENTS = 100;

function safeDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}
function idString(value: unknown) {
  return value instanceof ObjectId ? value.toHexString() : typeof value === "string" ? value : "";
}
function severityFor(action: string, reason: string) {
  const value = (action + " " + reason).toLowerCase();
  if (/failed login|login failed|credential stuffing|unauthori[sz]ed|privilege escalation|mfa bypass|token replay|suspicious session|security incident/.test(value)) return "high";
  if (/denied|blocked|rate limit|password reset|mfa|session|permission|suspend|reactivat|payout|refund|role|staff|account/.test(value)) return "medium";
  return "low";
}
function safeText(value: unknown, limit = 180) {
  return typeof value === "string" ? value.replace(/[\r\n\t]/g, " ").slice(0, limit) : "";
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  try {
    const db = await getDatabase();
    const now = new Date();
    const [rows, sessions, reviews, eventCount, activeSessions] = await Promise.all([
      db.collection("admin_audit_log").find({}, { projection: { action: 1, targetType: 1, targetId: 1, reason: 1, actorType: 1, createdAt: 1, nextStatus: 1 } }).sort({ createdAt: -1, _id: -1 }).limit(MAX_EVENTS).toArray(),
      db.collection("super_admin_sessions").find({ accountId: "primary", expiresAt: { $gt: now } }, { projection: { accountId: 1, createdAt: 1, lastSeenAt: 1, expiresAt: 1, mfaVerifiedAt: 1 } }).sort({ createdAt: -1 }).limit(100).toArray(),
      db.collection(REVIEW_COLLECTION).find({}, { projection: { sourceId: 1, status: 1, note: 1, reviewedAt: 1 } }).sort({ reviewedAt: -1, _id: -1 }).limit(500).toArray(),
      db.collection("admin_audit_log").countDocuments({}),
      db.collection("super_admin_sessions").countDocuments({ accountId: "primary", expiresAt: { $gt: now } })
    ]);
    const reviewBySource = new Map<string, typeof reviews[number]>();
    for (const review of reviews) reviewBySource.set(String(review.sourceId), review);
    const events = rows.map((row) => {
      const id = idString(row._id);
      const action = safeText(row.action, 100) || "unknown";
      const reason = safeText(row.reason, 180);
      const review = reviewBySource.get(id);
      return {
        id,
        action,
        targetType: safeText(row.targetType, 80) || "record",
        targetSuffix: idString(row.targetId).slice(-8),
        reason,
        actorType: safeText(row.actorType, 50) || "privileged actor",
        createdAt: safeDate(row.createdAt),
        severity: severityFor(action, reason),
        reviewStatus: review?.status === "reviewed" ? "reviewed" : "open",
        reviewNote: safeText(review?.note, 300),
        reviewedAt: safeDate(review?.reviewedAt)
      };
    });
    const counts = {
      totalAuditRecords: eventCount,
      eventsReturned: events.length,
      openHigh: events.filter((event) => event.severity === "high" && event.reviewStatus === "open").length,
      openMedium: events.filter((event) => event.severity === "medium" && event.reviewStatus === "open").length,
      activeSuperAdminSessions: activeSessions,
      mfaFreshSessions: sessions.filter((session) => session.mfaVerifiedAt instanceof Date && session.mfaVerifiedAt.getTime() > now.getTime() - 10 * 60 * 1000).length
    };
    return NextResponse.json({ events, sessions: sessions.map((session) => ({
      id: idString(session._id).slice(-8),
      createdAt: safeDate(session.createdAt),
      lastSeenAt: safeDate(session.lastSeenAt),
      expiresAt: safeDate(session.expiresAt),
      mfaFresh: session.mfaVerifiedAt instanceof Date && session.mfaVerifiedAt.getTime() > now.getTime() - 10 * 60 * 1000
    })), counts, limitations: ["This tracker analyzes existing privileged audit records and Super Admin sessions; it is not a network packet monitor or a complete failed-login detector.", "Client IP addresses and device fingerprints are not currently stored in the Super Admin session records, so this page does not invent or infer them."] }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "Security surveillance data is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  let body: { action?: unknown; eventId?: unknown; note?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON request body is required." }, { status: 400, headers: NO_STORE });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Request body must be an object." }, { status: 400, headers: NO_STORE });
  if (JSON.stringify(body).length > 4000) return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  const db = await getDatabase();
  const now = new Date();
  if (body.action === "review_event") {
    const eventId = typeof body.eventId === "string" ? body.eventId : "";
    if (!ObjectId.isValid(eventId)) return NextResponse.json({ error: "A valid event ID is required." }, { status: 400, headers: NO_STORE });
    const note = safeText(body.note, 300).trim();
    if (!note) return NextResponse.json({ error: "Add a brief investigation note before closing an alert." }, { status: 400, headers: NO_STORE });
    const source = await db.collection("admin_audit_log").findOne({ _id: new ObjectId(eventId) }, { projection: { _id: 1 } });
    if (!source) return NextResponse.json({ error: "The source event was not found." }, { status: 404, headers: NO_STORE });
    await db.collection(REVIEW_COLLECTION).updateOne(
      { sourceId: eventId },
      { $set: { sourceId: eventId, status: "reviewed", note, reviewedBy: "primary", reviewedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
    await db.collection("admin_audit_log").insertOne({
      actorId: "primary", actorType: "super_admin", action: "security_surveillance.event_reviewed",
      targetType: "admin_audit_log", targetId: new ObjectId(eventId), reason: note, createdAt: now,
      permissions: ["security_surveillance.review"]
    });
    return NextResponse.json({ ok: true, message: "Alert review recorded." }, { headers: NO_STORE });
  }
  if (body.action === "revoke_super_admin_sessions") {
    const confirmation = body.note === "REVOKE_ALL_SUPER_ADMIN_SESSIONS";
    if (!confirmation) return NextResponse.json({ error: "Explicit session-revocation confirmation is required." }, { status: 400, headers: NO_STORE });
    const result = await db.collection("super_admin_sessions").deleteMany({ accountId: "primary" });
    await db.collection("admin_audit_log").insertOne({
      actorId: "primary", actorType: "super_admin", action: "security_surveillance.all_super_admin_sessions_revoked",
      targetType: "super_admin_sessions", targetId: "primary",
      reason: "Emergency containment: all Super Admin sessions revoked by authorized Super Admin.",
      previousStatus: "active_sessions", nextStatus: "revoked",
      permissions: ["security_surveillance.revoke_sessions"], createdAt: now
    });
    return NextResponse.json({ ok: true, revokedCount: result.deletedCount, message: "All Super Admin sessions were revoked. Sign in again to continue." }, { headers: NO_STORE });
  }
  return NextResponse.json({ error: "Unsupported security action." }, { status: 400, headers: NO_STORE });
}
