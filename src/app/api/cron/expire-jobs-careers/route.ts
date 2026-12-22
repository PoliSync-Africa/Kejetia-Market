import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH_SIZE = 500;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim() || "";
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(token);
  return Boolean(secret) && header.startsWith("Bearer ") && expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

async function sendOnce(db: Awaited<ReturnType<typeof getDatabase>>, userId: ObjectId, key: string, title: string, message: string, now: Date) {
  try {
    await db.collection("notifications").updateOne(
      { "metadata.idempotencyKey": key },
      { $setOnInsert: {
        recipientId: userId,
        type: "jobs_careers_expiry_notice",
        title,
        message,
        read: false,
        createdAt: now,
        metadata: { idempotencyKey: key }
      } },
      { upsert: true }
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return;
    throw error;
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  await db.collection("notifications").createIndex(
    { "metadata.idempotencyKey": 1 },
    { unique: true, partialFilterExpression: { "metadata.idempotencyKey": { $type: "string" } }, name: "notifications_idempotency_key_unique" }
  );
  const now = new Date();
  const reminderCutoff = new Date(now.getTime() + 7 * DAY_MS);
  let profileReminders = 0;
  let vacancyReminders = 0;
  let profilesExpired = 0;
  let vacanciesExpired = 0;

  const profiles = await db.collection("job_seeker_profiles").find({
    status: "active",
    expiresAt: { $gt: now, $lte: reminderCutoff },
    expiryNoticeSentAt: { $exists: false }
  }).sort({ expiresAt: 1, _id: 1 }).limit(BATCH_SIZE).toArray();
  for (const profile of profiles) {
    if (!(profile.ownerId instanceof ObjectId) || !(profile.expiresAt instanceof Date)) continue;
    const key = "jobs-profile-expiry:" + profile._id.toString() + ":" + profile.expiresAt.toISOString();
    await sendOnce(db, profile.ownerId, key, "Job-seeker profile expires soon", "Your job-seeker profile expires in 7 days. Renew before expiry to keep it active.", now);
    const claimed = await db.collection("job_seeker_profiles").updateOne(
      { _id: profile._id, ownerId: profile.ownerId, status: "active", expiresAt: profile.expiresAt, expiryNoticeSentAt: { $exists: false } },
      { $set: { expiryNoticeSentAt: now, updatedAt: now } }
    );
    if (claimed.modifiedCount === 1) profileReminders++;
  }

  const vacancies = await db.collection("job_vacancies").find({
    status: "published",
    paymentStatus: { $in: ["verified", "exempt"] },
    expiresAt: { $gt: now, $lte: reminderCutoff },
    expiryNoticeSentAt: { $exists: false }
  }).sort({ expiresAt: 1, _id: 1 }).limit(BATCH_SIZE).toArray();
  for (const vacancy of vacancies) {
    if (!(vacancy.ownerId instanceof ObjectId) || !(vacancy.expiresAt instanceof Date)) continue;
    const key = "jobs-vacancy-expiry:" + vacancy._id.toString() + ":" + vacancy.expiresAt.toISOString();
    await sendOnce(db, vacancy.ownerId, key, "Vacancy expires soon", "Your vacancy “" + String(vacancy.title || "Untitled vacancy").slice(0, 140) + "” expires in 7 days. Renew before expiry to keep it published.", now);
    const claimed = await db.collection("job_vacancies").updateOne(
      { _id: vacancy._id, ownerId: vacancy.ownerId, status: "published", expiresAt: vacancy.expiresAt, expiryNoticeSentAt: { $exists: false } },
      { $set: { expiryNoticeSentAt: now, updatedAt: now } }
    );
    if (claimed.modifiedCount === 1) vacancyReminders++;
  }

  const expiredProfiles = await db.collection("job_seeker_profiles").find({
    status: "active",
    expiresAt: { $type: "date", $lte: now }
  }).sort({ expiresAt: 1, _id: 1 }).limit(BATCH_SIZE).toArray();
  for (const profile of expiredProfiles) {
    const changed = await db.collection("job_seeker_profiles").updateOne(
      { _id: profile._id, status: "active", expiresAt: profile.expiresAt },
      { $set: { status: "expired", expiredAt: now, updatedAt: now } }
    );
    if (changed.modifiedCount !== 1) continue;
    profilesExpired++;
    if (profile.ownerId instanceof ObjectId) {
      const key = "jobs-profile-expired:" + profile._id.toString() + ":" + new Date(profile.expiresAt).toISOString();
      await sendOnce(db, profile.ownerId, key, "Job-seeker profile expired", "Your 60-day job-seeker profile period has ended. Renew to reactivate it; there is no grace period.", now);
      await db.collection("job_seeker_profiles").updateOne({ _id: profile._id, status: "expired", expiresAt: profile.expiresAt, expiredNoticeSentAt: { $exists: false } }, { $set: { expiredNoticeSentAt: now } });
    }
  }

  const expiredVacancies = await db.collection("job_vacancies").find({
    status: "published",
    expiresAt: { $type: "date", $lte: now }
  }).sort({ expiresAt: 1, _id: 1 }).limit(BATCH_SIZE).toArray();
  for (const vacancy of expiredVacancies) {
    const changed = await db.collection("job_vacancies").updateOne(
      { _id: vacancy._id, status: "published", expiresAt: vacancy.expiresAt },
      { $set: { status: "expired", expiredAt: now, updatedAt: now } }
    );
    if (changed.modifiedCount !== 1) continue;
    vacanciesExpired++;
    if (vacancy.ownerId instanceof ObjectId) {
      const key = "jobs-vacancy-expired:" + vacancy._id.toString() + ":" + new Date(vacancy.expiresAt).toISOString();
      await sendOnce(db, vacancy.ownerId, key, "Vacancy expired", "Your vacancy “" + String(vacancy.title || "Untitled vacancy").slice(0, 140) + "” has expired. It is no longer visible in public job search; there is no grace period.", now);
      await db.collection("job_vacancies").updateOne({ _id: vacancy._id, status: "expired", expiresAt: vacancy.expiresAt, expiredNoticeSentAt: { $exists: false } }, { $set: { expiredNoticeSentAt: now } });
    }
  }

  const profilesNeedingExpiryNotice = await db.collection("job_seeker_profiles").find({ status: "expired", expiresAt: { $lte: now }, expiredNoticeSentAt: { $exists: false } }).limit(BATCH_SIZE).toArray();
  for (const profile of profilesNeedingExpiryNotice) {
    if (!(profile.ownerId instanceof ObjectId) || !(profile.expiresAt instanceof Date)) continue;
    const key = "jobs-profile-expired:" + profile._id.toString() + ":" + profile.expiresAt.toISOString();
    await sendOnce(db, profile.ownerId, key, "Job-seeker profile expired", "Your 60-day job-seeker profile period has ended. Renew to reactivate it; there is no grace period.", now);
    await db.collection("job_seeker_profiles").updateOne({ _id: profile._id, status: "expired", expiresAt: profile.expiresAt, expiredNoticeSentAt: { $exists: false } }, { $set: { expiredNoticeSentAt: now } });
  }
  const vacanciesNeedingExpiryNotice = await db.collection("job_vacancies").find({ status: "expired", expiresAt: { $lte: now }, expiredNoticeSentAt: { $exists: false } }).limit(BATCH_SIZE).toArray();
  for (const vacancy of vacanciesNeedingExpiryNotice) {
    if (!(vacancy.ownerId instanceof ObjectId) || !(vacancy.expiresAt instanceof Date)) continue;
    const key = "jobs-vacancy-expired:" + vacancy._id.toString() + ":" + vacancy.expiresAt.toISOString();
    await sendOnce(db, vacancy.ownerId, key, "Vacancy expired", "Your vacancy “" + String(vacancy.title || "Untitled vacancy").slice(0, 140) + "” has expired. It is no longer visible in public job search; there is no grace period.", now);
    await db.collection("job_vacancies").updateOne({ _id: vacancy._id, status: "expired", expiresAt: vacancy.expiresAt, expiredNoticeSentAt: { $exists: false } }, { $set: { expiredNoticeSentAt: now } });
  }

  return NextResponse.json({ ok: true, profileReminders, vacancyReminders, profilesExpired, vacanciesExpired, processedAt: now.toISOString() }, { headers: NO_STORE });
}
