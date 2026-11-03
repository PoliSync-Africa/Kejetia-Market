import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { cleanEmail, cleanPhone, createSession, hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SIGNUP_WINDOW_MS = 60 * 60 * 1000;

async function consumeSignupAttempt(db: Awaited<ReturnType<typeof getDatabase>>, key: string, limit: number, now: Date) {
  const cutoff = new Date(now.getTime() - SIGNUP_WINDOW_MS);
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("auth_rate_limits");
  await limits.updateOne(
    { key },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
        expiresAt: new Date(now.getTime() + SIGNUP_WINDOW_MS),
      },
    }],
    { upsert: true },
  );
  const record = await limits.findOne({ key }, { projection: { count: 1 } });
  return Number(record?.count || 0) <= limit;
}

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return jsonError("Account service is not configured.", 503);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request.");

  const requestedAccountType = body.accountType === "seller" ? "seller" : body.accountType === "buyer" || body.accountType === undefined ? "buyer" : null;
  if (!requestedAccountType || body.sellerProfile) {
    return jsonError("Choose Buyer or Seller. Seller registration starts a separate application and does not grant selling access until approval.", 400);
  }

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const email = cleanEmail(body.email);
  const phone = cleanPhone(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const dateOfBirth = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  const legalConsent = body.legalConsent === true;
  const legalVersion = typeof body.legalVersion === "string" ? body.legalVersion.trim() : "";

  if (!firstName || !surname) return jsonError("First name and surname are required.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return jsonError("Date of birth is required.");

  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== dateOfBirth) {
    return jsonError("Enter a valid date of birth.");
  }

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (birthDate >= todayUtc) return jsonError("Date of birth must be in the past.");

  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  if (todayUtc.getUTCMonth() < birthDate.getUTCMonth() || (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() < birthDate.getUTCDate())) age--;

  if (age < 18) {
    return jsonError("A parent or legal guardian must complete the required consent process before a person under 18 can create an account. Please contact Kejetia Market support for guidance.", 403);
  }
  if (!legalConsent || legalVersion !== "2026-10-27") {
    return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  }
  if (!email && !phone) return jsonError("Provide an email address or phone number.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");

  const db = await getDatabase();
  const signupIdentifier = email || phone;
  const identifierKey = createHash("sha256").update(`signup-identifier:${signupIdentifier}`).digest("hex");
  const forwardedIp = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipKey = forwardedIp ? createHash("sha256").update(`signup-ip:${forwardedIp}`).digest("hex") : "";
  const identifierAllowed = await consumeSignupAttempt(db, identifierKey, 3, now);
  const ipAllowed = ipKey ? await consumeSignupAttempt(db, ipKey, 15, now) : true;
  if (!identifierAllowed || !ipAllowed) {
    return jsonError("Too many account creation attempts. Please wait one hour before trying again.", 429);
  }

  const duplicate = await db.collection("users").findOne({
    $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
  });
  if (duplicate) return jsonError("An account already exists with those details.", 409);

  const passwordHash = await hashPassword(password);
  let userId: ObjectId;
  try {
    const result = await db.collection("users").insertOne({
      firstName,
      surname,
      email: email || undefined,
      phone: phone || undefined,
      passwordHash,
      dateOfBirth,
      ageCategory: "adult",
      role: "buyer",
      sellerStatus: "not_seller",
      verified: false,
      legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: requestedAccountType },
      createdAt: now,
      updatedAt: now,
    });
    userId = result.insertedId;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return jsonError("An account already exists with those details.", 409);
    }
    throw error;
  }

  await createSession(userId);
  return NextResponse.json({
    user: { firstName, surname, email: email || null, phone: phone || null, role: "buyer", sellerStatus: "not_seller", businessType: null },
    intendedAccountType: requestedAccountType,
    message: requestedAccountType === "seller"
      ? "Account created. Continue to the Seller Centre to complete your seller application. Selling access requires approval."
      : "Buyer account created.",
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
