import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { hashSellerPhoneCode, hashSellerPhoneToken, type SellerPhoneVerificationChallenge } from "@/lib/seller-phone-verification";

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
  if (parsed.kind !== "ok") return errorResponse("Invalid request body.", 400);
  const body = parsed.value;
  if (!body || typeof body !== "object" || Array.isArray(body)) return errorResponse("Invalid request.", 400);

  const challengeId = typeof body.challengeId === "string" ? body.challengeId.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code)) {
    return errorResponse("Enter the six-digit mobile verification code.", 400);
  }
  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Mobile verification is temporarily unavailable. Please retry shortly." }, { status: 503, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const rateKey = createHash("sha256").update("seller-phone-verify:" + (trustedIp || "development") + ":" + challengeId).digest("hex");
  if (!(await consumeAuthRateLimit(db, rateKey, 10, 60 * 60 * 1000, now))) {
    return NextResponse.json({ error: "Too many verification attempts. Request a new code." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });
  }

  const collection = db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges");
  const record = await collection.findOne({ _id: challengeId, expiresAt: { $gt: now } });
  if (!record) return errorResponse("This code has expired or is invalid. Request a new code.", 400);
  if (record.verifiedAt || record.verificationTokenHash) {
    return errorResponse("This code has already been used. Continue registration or request a new code.", 400);
  }

  const user = await getCurrentUser();
  if (record.userId) {
    if (!user || !user._id.equals(record.userId)) return errorResponse("Sign in to the same account that requested this verification code.", 403);
  } else if (user) {
    return errorResponse("You are already signed in. Continue seller registration with your existing account.", 409);
  }

  if (Number(record.attempts || 0) >= 5) {
    await collection.deleteOne({ _id: challengeId });
    return errorResponse("Too many incorrect attempts. Request a new code.", 429);
  }

  let submittedHash: string;
  try {
    submittedHash = hashSellerPhoneCode(code);
  } catch {
    return errorResponse("Mobile verification is not configured securely. Please contact support.", 503);
  }
  if (submittedHash !== record.codeHash) {
    const updated = await collection.updateOne(
      { _id: challengeId, codeHash: record.codeHash, expiresAt: { $gt: now }, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 } },
    );
    if (!updated.modifiedCount) return errorResponse("This code is invalid, expired, or already used. Request a new code.", 400);
    const after = await collection.findOne({ _id: challengeId }, { projection: { attempts: 1 } });
    const attempts = Number(after?.attempts || 0);
    if (attempts >= 5) await collection.deleteOne({ _id: challengeId, attempts: { $gte: 5 } });
    return errorResponse(attempts >= 5 ? "Too many incorrect attempts. Request a new code." : "That verification code is incorrect.", attempts >= 5 ? 429 : 400);
  }

  const token = randomBytes(32).toString("base64url");
  let tokenHash: string;
  try {
    tokenHash = hashSellerPhoneToken(token);
  } catch {
    return errorResponse("Mobile verification is not configured securely. Please contact support.", 503);
  }
  const consumed = await collection.updateOne(
    { _id: challengeId, codeHash: submittedHash, expiresAt: { $gt: now }, verifiedAt: { $exists: false } },
    {
      $set: { verifiedAt: now, verificationTokenHash: tokenHash, expiresAt: new Date(now.getTime() + 2 * 60 * 60_000) },
      $unset: { codeHash: "" },
    },
  );
  if (consumed.modifiedCount !== 1) return errorResponse("This code has expired or was already used. Request a new code.", 400);

  // Legacy pending applications can finish phone verification without creating
  // another application. For new buyer accounts, the profile is created only
  // when the application is submitted, so the later submit handler records it.
  if (record.userId) {
    await db.collection("users").updateOne(
      { _id: record.userId },
      { $set: { phone: record.phone, phoneVerifiedAt: now, updatedAt: now } },
    );
    await db.collection("seller_profiles").updateOne(
      { userId: record.userId },
      { $set: { phone: record.phone, phoneVerifiedAt: now, updatedAt: now } },
    );
  }

  return NextResponse.json({
    verified: true,
    verificationToken: token,
    expiresInSeconds: 1200,
    message: "Mobile number verified successfully.",
  }, { headers: NO_STORE });
}
