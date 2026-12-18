import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;
const NO_STORE = { "Cache-Control": "no-store" };

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim() || "";
  const suppliedHeader = request.headers.get("authorization") || "";
  const supplied = suppliedHeader.startsWith("Bearer ") ? suppliedHeader.slice(7).trim() : "";
  const expectedBytes = Buffer.from(secret);
  const suppliedBytes = Buffer.from(supplied);
  return Boolean(secret && suppliedHeader.startsWith("Bearer ") &&
    expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes));
}

function birthdayMatches(dateOfBirth: unknown, monthDay: string, isLeapDayFallback: boolean) {
  if (typeof dateOfBirth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return false;
  return dateOfBirth.slice(5) === monthDay || (isLeapDayFallback && dateOfBirth.slice(5) === "02-29");
}

function firstName(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, "").slice(0, 50) || "there"
    : "there";
}

async function sendBirthdaySms(phone: unknown, name: string) {
  const apiKey = process.env.ARKESEL_API_KEY;
  const sender = process.env.ARKESEL_SENDER_ID;
  if (!apiKey || !sender || typeof phone !== "string" || !/^\+233\d{9}$/.test(phone)) {
    return { sent: false, reason: "not_configured_or_invalid_phone" };
  }
  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender,
        message: "Happy Birthday, " + name + "! 🎉 The entire team at Kejetia Online Mall wishes you good health, happiness, and prosperity on your special day.",
        recipients: [phone]
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store"
    });
    const data: unknown = await response.json().catch(() => null);
    const providerStatus = data && typeof data === "object" ? (data as { status?: unknown }).status : null;
    return response.ok && providerStatus === "success"
      ? { sent: true, reason: "sent" }
      : { sent: false, reason: "provider_error" };
  } catch {
    return { sent: false, reason: "provider_error" };
  }
}

async function runBirthdayWishes(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: NO_STORE });
  }

  const db = await getDatabase();
  const now = new Date();
  const year = now.getUTCFullYear();
  const monthDay = now.toISOString().slice(5, 10);
  const leapDayFallback = monthDay === "03-01" && !isLeapYear(year);
  const activeFilter = {
    status: { $nin: ["disabled", "deleted", "suspended", "pending_deletion"] },
    isActive: { $ne: false },
    lastBirthdayWishYear: { $ne: year }
  };
  const users = db.collection("users");
  const profiles = db.collection("seller_profiles");
  const candidates = new Map<string, { userId: unknown; dateOfBirth: unknown; firstName: unknown; phone: unknown }>();

  const userRows = await users.find(activeFilter, {
    projection: { _id: 1, dateOfBirth: 1, firstName: 1, phone: 1 }
  }).limit(10000).toArray();
  for (const user of userRows) {
    if (birthdayMatches(user.dateOfBirth, monthDay, leapDayFallback)) {
      candidates.set(String(user._id), {
        userId: user._id, dateOfBirth: user.dateOfBirth, firstName: user.firstName, phone: user.phone
      });
    }
  }

  const profileRows = await profiles.find({
    status: "approved",
    dateOfBirth: { $type: "string" },
    userId: { $exists: true }
  }, { projection: { userId: 1, dateOfBirth: 1 } }).limit(10000).toArray();
  for (const profile of profileRows) {
    if (!birthdayMatches(profile.dateOfBirth, monthDay, leapDayFallback)) continue;
    const userId = profile.userId;
    const key = String(userId);
    if (candidates.has(key)) continue;
    const user = await users.findOne({ _id: userId, ...activeFilter }, {
      projection: { _id: 1, firstName: 1, phone: 1, lastBirthdayWishYear: 1 }
    });
    if (user && user.lastBirthdayWishYear !== year) {
      candidates.set(key, {
        userId: user._id, dateOfBirth: profile.dateOfBirth, firstName: user.firstName, phone: user.phone
      });
    }
  }

  let claimed = 0;
  let smsSent = 0;
  let smsFailed = 0;
  let notificationsCreated = 0;
  for (const candidate of candidates.values()) {
    // Claim before side effects: concurrent/retried cron invocations cannot send duplicates.
    const claim = await users.updateOne(
      { _id: candidate.userId, ...activeFilter },
      { $set: { lastBirthdayWishYear: year, lastBirthdayWishClaimedAt: now } }
    );
    if (claim.modifiedCount !== 1) continue;
    claimed++;
    const name = firstName(candidate.firstName);
    const sms = await sendBirthdaySms(candidate.phone, name);
    if (sms.sent) smsSent++; else smsFailed++;

    await db.collection("notifications").updateOne(
      { recipientId: candidate.userId, type: "birthday_wish", birthdayWishYear: year },
      { $setOnInsert: {
        recipientId: candidate.userId,
        type: "birthday_wish",
        title: "Happy Birthday from Kejetia Online Mall! 🎂",
        body: "Wishing you a joyful celebration and great success in the year ahead.",
        link: "/account",
        read: false,
        birthdayWishYear: year,
        createdAt: now
      } },
      { upsert: true }
    );
    notificationsCreated++;
  }

  return NextResponse.json({
    ok: true, year, monthDay, leapDayFallback, matched: candidates.size,
    claimed, smsSent, smsFailed, notificationsCreated
  }, { headers: NO_STORE });
}

function isLeapYear(year: number) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export async function GET(request: Request) { return runBirthdayWishes(request); }
export async function POST(request: Request) { return runBirthdayWishes(request); }
