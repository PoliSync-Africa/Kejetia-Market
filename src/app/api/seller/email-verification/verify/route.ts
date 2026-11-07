import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { hashSellerEmailCode, hashSellerEmailToken, type SellerEmailVerificationChallenge } from "@/lib/seller-email-verification";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return errorResponse("Invalid request body.", 400);
  }
  const body = parsed.value as Record<string, unknown>;
  const challengeId = typeof body.challengeId === "string" ? body.challengeId.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return errorResponse("Enter a valid email address and six-digit verification code.", 400);
  }

  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Email verification is temporarily unavailable. Please retry shortly." }, { status: 503, headers: { ...NO_STORE, "Retry-After": "60" } });
  }
  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const rateKey = createHash("sha256").update("seller-email-verify:" + email + ":ip:" + (trustedIp || "development")).digest("hex");
  if (!(await consumeAuthRateLimit(db, rateKey, 10, 60 * 60 * 1000, now))) {
    return NextResponse.json({ error: "Too many verification attempts. Request a new code later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });
  }

  const collection = db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges");
  const record = await collection.findOne({ _id: challengeId, email, expiresAt: { $gt: now } });
  if (!record) return errorResponse("This code has expired or is invalid. Request a new code.", 400);
  if (record.verifiedAt || record.verificationTokenHash) return errorResponse("This code has already been used. Continue registration or request a new code.", 400);

  const currentUser = await getCurrentUser();
  if (record.userId) {
    if (!currentUser || !currentUser._id.equals(record.userId)) return errorResponse("Sign in to the same account that requested this email verification code.", 403);
  } else if (currentUser) {
    return errorResponse("You are already signed in. Continue seller registration with your existing account.", 409);
  }

  if (Number(record.attempts || 0) >= 5) {
    await collection.deleteOne({ _id: challengeId });
    return errorResponse("Too many incorrect attempts. Request a new code.", 429);
  }

  let submittedHash: string;
  try { submittedHash = hashSellerEmailCode(code); }
  catch { return errorResponse("Email verification is not configured securely. Please contact support.", 503); }
  if (submittedHash !== record.codeHash) {
    const changed = await collection.updateOne(
      { _id: challengeId, codeHash: record.codeHash, expiresAt: { $gt: now }, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 } }
    );
    if (!changed.modifiedCount) return errorResponse("This code is invalid, expired, or already used. Request a new code.", 400);
    const updated = await collection.findOne({ _id: challengeId }, { projection: { attempts: 1 } });
    const attempts = Number(updated?.attempts || 0);
    if (attempts >= 5) await collection.deleteOne({ _id: challengeId, attempts: { $gte: 5 } });
    return errorResponse(attempts >= 5 ? "Too many incorrect attempts. Request a new code." : "That verification code is incorrect.", attempts >= 5 ? 429 : 400);
  }

  const token = randomBytes(32).toString("base64url");
  let verificationTokenHash: string;
  try { verificationTokenHash = hashSellerEmailToken(token); }
  catch { return errorResponse("Email verification is not configured securely. Please contact support.", 503); }
  const verified = await collection.updateOne(
    { _id: challengeId, email, codeHash: submittedHash, expiresAt: { $gt: now }, verifiedAt: { $exists: false } },
    { $set: { verifiedAt: now, verificationTokenHash, expiresAt: new Date(now.getTime() + 2 * 60 * 60_000) }, $unset: { codeHash: "" } }
  );
  if (verified.modifiedCount !== 1) return errorResponse("This code has expired or was already used. Request a new code.", 400);

  if (record.userId) {
    await db.collection("users").updateOne(
      { _id: record.userId, email },
      { $set: { emailVerifiedAt: now, emailVerificationRequired: false, verified: true, updatedAt: now } }
    );
  }

  return NextResponse.json({
    verified: true,
    challengeId,
    verificationToken: token,
    expiresInSeconds: 7200,
    message: "Email address verified successfully."
  }, { headers: NO_STORE });
}
