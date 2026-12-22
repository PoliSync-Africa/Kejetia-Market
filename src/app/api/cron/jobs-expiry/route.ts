import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const DAY_MS = 24 * 60 * 60 * 1000;

async function runExpirySweep(request: Request) {
  const secret = process.env.CRON_SECRET?.trim() || "";
  const authorization = request.headers.get("authorization") || "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied);
  if (!secret || !authorization.startsWith("Bearer ") || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: NO_STORE });
  }

  const db = await getDatabase();
  const now = new Date();
  // Catch up after a missed cron run; deduplication is enforced by the per-record claim.
  const noticeEnd = new Date(now.getTime() + 7 * DAY_MS);
  const result = { vacancyNotices: 0, profileNotices: 0, vacanciesExpired: 0, profilesExpired: 0 };

  const vacancyCandidates = await db.collection("job_vacancies").find({
    paymentStatus: "verified",
    status: "published",
    expiresAt: { $gt: now, $lte: noticeEnd },
    expiryNoticeSentAt: { $exists: false }
  }, { projection: { _id: 1, ownerId: 1, title: 1, expiresAt: 1 } }).limit(500).toArray();

  for (const vacancy of vacancyCandidates) {
    const claim = await db.collection("job_vacancies").updateOne(
      { _id: vacancy._id, status: "published", expiresAt: vacancy.expiresAt, expiryNoticeSentAt: { $exists: false }, $or: [{ expiryNoticeClaimedAt: { $exists: false } }, { expiryNoticeClaimedAt: { $lte: new Date(now.getTime() - 30 * 60 * 1000) } }] },
      { $set: { expiryNoticeClaimedAt: now } }
    );
    if (claim.modifiedCount !== 1) continue;
    try {
      // Recover the crash window where notification insertion succeeded but the
      // vacancy's sent marker did not. The claim serializes normal concurrent runs.
      const existingNotice = await db.collection("notifications").findOne({
        recipientId: vacancy.ownerId,
        type: "job_vacancy_expiry_notice",
        "metadata.vacancyId": vacancy._id.toString(),
        "metadata.expiresAt": vacancy.expiresAt
      });
      if (existingNotice) {
        await db.collection("job_vacancies").updateOne(
          { _id: vacancy._id, expiryNoticeClaimedAt: now },
          { $set: { expiryNoticeSentAt: existingNotice.createdAt ?? now }, $unset: { expiryNoticeClaimedAt: "" } }
        );
        continue;
      }
      await db.collection("notifications").insertOne({
        recipientId: vacancy.ownerId,
        type: "job_vacancy_expiry_notice",
        title: "Your vacancy expires soon",
        message: "Your vacancy “" + String(vacancy.title || "Untitled vacancy").slice(0, 160) + "” expires soon. Renew it before the displayed expiry date to keep it visible.",
        read: false,
        createdAt: now,
        metadata: { vacancyId: vacancy._id.toString(), expiresAt: vacancy.expiresAt }
      });
      await db.collection("job_vacancies").updateOne(
        { _id: vacancy._id, expiryNoticeClaimedAt: now },
        { $set: { expiryNoticeSentAt: now }, $unset: { expiryNoticeClaimedAt: "" } }
      );
      result.vacancyNotices++;
    } catch {
      await db.collection("job_vacancies").updateOne(
        { _id: vacancy._id, expiryNoticeClaimedAt: now },
        { $unset: { expiryNoticeClaimedAt: "" } }
      );
    }
  }

  const profileCandidates = await db.collection("job_seeker_profiles").find({
    status: "active",
    paymentStatus: "verified",
    expiresAt: { $gt: now, $lte: noticeEnd },
    expiryNoticeSentAt: { $exists: false }
  }, { projection: { _id: 1, ownerId: 1, expiresAt: 1 } }).limit(500).toArray();

  for (const profile of profileCandidates) {
    const claim = await db.collection("job_seeker_profiles").updateOne(
      { _id: profile._id, status: "active", expiresAt: profile.expiresAt, expiryNoticeSentAt: { $exists: false }, $or: [{ expiryNoticeClaimedAt: { $exists: false } }, { expiryNoticeClaimedAt: { $lte: new Date(now.getTime() - 30 * 60 * 1000) } }] },
      { $set: { expiryNoticeClaimedAt: now } }
    );
    if (claim.modifiedCount !== 1) continue;
    try {
      // Recover the crash window where notification insertion succeeded but the
      // profile's sent marker did not, without creating a second notification.
      const existingNotice = await db.collection("notifications").findOne({
        recipientId: profile.ownerId,
        type: "job_profile_expiry_notice",
        "metadata.profileId": profile._id.toString(),
        "metadata.expiresAt": profile.expiresAt
      });
      if (existingNotice) {
        await db.collection("job_seeker_profiles").updateOne(
          { _id: profile._id, expiryNoticeClaimedAt: now },
          { $set: { expiryNoticeSentAt: existingNotice.createdAt ?? now }, $unset: { expiryNoticeClaimedAt: "" } }
        );
        continue;
      }
      await db.collection("notifications").insertOne({
        recipientId: profile.ownerId,
        type: "job_profile_expiry_notice",
        title: "Your job-seeker profile expires soon",
        message: "Your job-seeker profile expires soon. Renew it before the displayed expiry date to keep it active and discoverable.",
        read: false,
        createdAt: now,
        metadata: { profileId: profile._id.toString(), expiresAt: profile.expiresAt }
      });
      await db.collection("job_seeker_profiles").updateOne(
        { _id: profile._id, expiryNoticeClaimedAt: now },
        { $set: { expiryNoticeSentAt: now }, $unset: { expiryNoticeClaimedAt: "" } }
      );
      result.profileNotices++;
    } catch {
      await db.collection("job_seeker_profiles").updateOne(
        { _id: profile._id, expiryNoticeClaimedAt: now },
        { $unset: { expiryNoticeClaimedAt: "" } }
      );
    }
  }

  const vacancies = await db.collection("job_vacancies").updateMany(
    { status: "published", expiresAt: { $lte: now } },
    { $set: { status: "expired", expiredAt: now, updatedAt: now } }
  );
  result.vacanciesExpired = vacancies.modifiedCount;
  const profiles = await db.collection("job_seeker_profiles").updateMany(
    { status: "active", expiresAt: { $lte: now } },
    { $set: { status: "expired", expiredAt: now, discoverable: false, updatedAt: now } }
  );
  result.profilesExpired = profiles.modifiedCount;
  return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
}

export async function GET(request: Request) { return runExpirySweep(request); }
export async function POST(request: Request) { return runExpirySweep(request); }
