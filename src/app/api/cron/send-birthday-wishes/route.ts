import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { birthdayMatchesUtcDate, birthdayWishKey } from "@/lib/birthday-wishes.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7).trim());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function accountId(value: unknown) {
  if (value instanceof ObjectId) return value;
  const text = typeof value === "string" ? value : "";
  return ObjectId.isValid(text) ? new ObjectId(text) : null;
}

function firstName(value: unknown) {
  const name = typeof value === "string" ? value.trim().split(/\s+/)[0] : "";
  return name ? name.slice(0, 60) : "there";
}

async function sendBirthdaySms(phone: string, name: string): Promise<{ ok: true; reason?: undefined } | { ok: false; reason: string }> {
  const apiKey = process.env.ARKESEL_API_KEY;
  const sender = process.env.ARKESEL_SENDER_ID;
  if (!apiKey || !sender) return { ok: false, reason: "not_configured" };
  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender,
        message: `Happy Birthday, ${name}! 🎉 The entire team at Kejetia Online Mall wishes you good health, happiness, and prosperity on your special day.`,
        recipients: [phone]
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const data: unknown = await response.json().catch(() => null);
    const status = data && typeof data === "object" ? (data as { status?: unknown }).status : null;
    return response.ok && status === "success" ? { ok: true } : { ok: false, reason: "provider_error" };
  } catch {
    return { ok: false, reason: "provider_error" };
  }
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return NextResponse.json({ error: "Birthday wishes cron is not configured." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const now = new Date();
  const year = now.getUTCFullYear();
  const suffix = now.toISOString().slice(5, 10);
  const dobPatterns = [new RegExp(`-${suffix}import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { birthdayMatchesUtcDate, birthdayWishKey } from "@/lib/birthday-wishes.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7).trim());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function accountId(value: unknown) {
  if (value instanceof ObjectId) return value;
  const text = typeof value === "string" ? value : "";
  return ObjectId.isValid(text) ? new ObjectId(text) : null;
}

function firstName(value: unknown) {
  const name = typeof value === "string" ? value.trim().split(/\s+/)[0] : "";
  return name ? name.slice(0, 60) : "there";
}

async function sendBirthdaySms(phone: string, name: string) {
  const apiKey = process.env.ARKESEL_API_KEY;
  const sender = process.env.ARKESEL_SENDER_ID;
  if (!apiKey || !sender) return { ok: false, reason: "not_configured" };
  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender,
        message: `Happy Birthday, ${name}! 🎉 The entire team at Kejetia Online Mall wishes you good health, happiness, and prosperity on your special day.`,
        recipients: [phone]
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const data: unknown = await response.json().catch(() => null);
    const status = data && typeof data === "object" ? (data as { status?: unknown }).status : null;
    return response.ok && status === "success" ? { ok: true } : { ok: false, reason: "provider_error" };
  } catch {
    return { ok: false, reason: "provider_error" };
  }
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return NextResponse.json({ error: "Birthday wishes cron is not configured." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const now = new Date();
  const year = now.getUTCFullYear();
)];
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  if (suffix === "03-01" && !isLeapYear) dobPatterns.push(/-02-29$/);
  const dobFilter = { $or: dobPatterns.map(pattern => ({ dateOfBirth: { $type: "string", $regex: pattern } })) };
  const db = await getDatabase();

  // The query is deliberately limited to plausible date-only DOB values. The
  // helper below validates the calendar date and handles February 29 consistently.
  const [users, profiles] = await Promise.all([
    db.collection("users").find({
      ...dobFilter,
      status: { $nin: ["suspended", "deleted", "disabled", "pending_deletion"] },
      deletedAt: { $exists: false }, disabledAt: { $ne: true }, deletionRequestedAt: { $exists: false }
    }, { projection: { _id: 1, firstName: 1, surname: 1, name: 1, phone: 1, dateOfBirth: 1 } }).limit(10000).toArray(),
    db.collection("seller_profiles").find({
      ...dobFilter,
      status: "approved"
    }, { projection: { userId: 1, dateOfBirth: 1 } }).limit(10000).toArray()
  ]);

  const candidates = new Map();
  for (const user of users) {
    if (birthdayMatchesUtcDate(user.dateOfBirth, now)) candidates.set(String(user._id), user);
  }
  const profileIds = profiles
    .filter(profile => birthdayMatchesUtcDate(profile.dateOfBirth, now))
    .map(profile => accountId(profile.userId))
    .filter((id): id is ObjectId => Boolean(id));
  if (profileIds.length) {
    const profileUsers = await db.collection("users").find({
      _id: { $in: profileIds },
      status: { $nin: ["suspended", "deleted", "disabled", "pending_deletion"] },
      deletedAt: { $exists: false }, disabledAt: { $ne: true }, deletionRequestedAt: { $exists: false }
    }, { projection: { _id: 1, firstName: 1, surname: 1, name: 1, phone: 1, dateOfBirth: 1 } }).toArray();
    for (const user of profileUsers) {
      if (birthdayMatchesUtcDate(user.dateOfBirth, now) || profiles.some(p => String(p.userId) === String(user._id) && birthdayMatchesUtcDate(p.dateOfBirth, now))) {
        candidates.set(String(user._id), user);
      }
    }
  }

  let created = 0, smsSent = 0, smsFailed = 0, skipped = 0;
  const outbox = db.collection("birthday_wish_outbox");
  const notifications = db.collection("notifications");
  for (const user of candidates.values()) {
    const id = accountId(user._id);
    if (!id) { skipped += 1; continue; }
    const key = birthdayWishKey(id.toHexString(), year);
    await outbox.updateOne({ _id: key }, {
      $setOnInsert: { _id: key, userId: id, year, status: "pending", attempts: 0, createdAt: now, updatedAt: now }
    }, { upsert: true });

    const claim = await outbox.findOneAndUpdate({
      _id: key,
      $or: [
        { status: { $in: ["pending", "failed"] } },
        { status: "sending", leaseUntil: { $lte: now } }
      ]
    }, {
      $set: { status: "sending", leaseUntil: new Date(now.getTime() + 60_000), lastAttemptAt: now, updatedAt: now },
      $inc: { attempts: 1 }
    }, { returnDocument: "after" });
    if (!claim) { skipped += 1; continue; }

    try {
      const notice = await notifications.updateOne({ key }, {
        $setOnInsert: {
          key, recipientId: id, type: "birthday_wish",
          title: "Happy Birthday from Kejetia Online Mall! 🎂",
          body: "Wishing you a joyful celebration and great success in the year ahead.",
          link: "/account", read: false, createdAt: now
        }
      }, { upsert: true });
      if (notice.upsertedCount === 1) created += 1;
    } catch {
      await outbox.updateOne({ _id: key, status: "sending" }, {
        $set: { status: "failed", lastError: "notification_persistence_failed", updatedAt: new Date() },
        $unset: { leaseUntil: "" }
      });
      skipped += 1;
      continue;
    }

    const phone = typeof user.phone === "string" ? user.phone.trim() : "";
    const sms = phone ? await sendBirthdaySms(phone, firstName(user.firstName || user.name)) : { ok: false, reason: "phone_missing" };
    const completedAt = new Date();
    await outbox.updateOne({ _id: key, status: "sending" }, {
      $set: {
        status: sms.ok ? "sent" : "failed",
        smsStatus: sms.ok ? "sent" : "failed",
        smsFailureReason: sms.ok ? null : sms.reason,
        completedAt: sms.ok ? completedAt : null,
        updatedAt: completedAt
      },
      $unset: { leaseUntil: "" }
    });
    if (sms.ok) smsSent += 1; else smsFailed += 1;
  }

  return NextResponse.json({
    ok: true, date: now.toISOString().slice(0, 10), candidates: candidates.size,
    notificationsCreated: created, smsSent, smsFailed, skipped
  }, { headers: { "Cache-Control": "no-store" } });
}
