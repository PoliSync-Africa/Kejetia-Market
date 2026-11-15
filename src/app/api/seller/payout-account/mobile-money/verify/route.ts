import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { hashSellerPhoneCode } from "@/lib/seller-phone-verification";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required.", 401);
  if (user.role !== "seller" || user.sellerStatus !== "approved") return errorResponse("Approved seller access required.", 403);
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request too large.", 413);
  if (parsed.kind !== "ok") return errorResponse("Invalid request.", 400);

  const body = parsed.value;
  const challengeId = typeof body.challengeId === "string" ? body.challengeId.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code)) return errorResponse("Enter the six-digit SMS verification code.", 400);

  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) return errorResponse("Mobile verification is temporarily unavailable. Please retry shortly.", 503);
  const db = await getDatabase();
  const rateKey = createHash("sha256").update("payout-mobile-money-verify:" + (trustedIp || "development") + ":" + challengeId).digest("hex");
  if (!(await consumeAuthRateLimit(db, rateKey, 10, 60 * 60_000, now))) return NextResponse.json({ error: "Too many verification attempts. Request a new code." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });

  type MobileMoneyChallenge = {
    _id: string;
    userId: typeof user._id;
    phone: string;
    provider: string;
    accountCiphertext: string;
    codeHash?: string;
    attempts: number;
    createdAt: Date;
    expiresAt: Date;
    verifiedAt?: Date;
  };
  const challenges = db.collection<MobileMoneyChallenge>("seller_payout_mobile_money_challenges");
  const challenge = await challenges.findOne({ _id: challengeId, userId: user._id, expiresAt: { $gt: now } });
  if (!challenge || typeof challenge.codeHash !== "string" || challenge.verifiedAt) return errorResponse("This code has expired, is invalid, or has already been used. Request a new code.", 400);
  if (Number(challenge.attempts || 0) >= 5) {
    await challenges.deleteOne({ _id: challengeId, userId: user._id });
    return errorResponse("Too many incorrect attempts. Request a new code.", 429);
  }

  let submittedHash: string;
  try {
    submittedHash = hashSellerPhoneCode(code);
  } catch {
    return errorResponse("Mobile verification is not configured securely. Contact support.", 503);
  }
  if (submittedHash !== challenge.codeHash) {
    const changed = await challenges.updateOne({ _id: challengeId, userId: user._id, codeHash: challenge.codeHash, expiresAt: { $gt: now }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } });
    if (changed.modifiedCount !== 1) return errorResponse("This code is invalid, expired, or already used. Request a new code.", 400);
    const current = await challenges.findOne({ _id: challengeId }, { projection: { attempts: 1 } });
    const attempts = Number(current?.attempts || 0);
    if (attempts >= 5) await challenges.deleteOne({ _id: challengeId, attempts: { $gte: 5 } });
    return errorResponse(attempts >= 5 ? "Too many incorrect attempts. Request a new code." : "That verification code is incorrect.", attempts >= 5 ? 429 : 400);
  }

  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const consumed = await challenges.updateOne(
        { _id: challengeId, userId: user._id, codeHash: submittedHash, expiresAt: { $gt: now }, verifiedAt: { $exists: false }, attempts: { $lt: 5 } },
        { $set: { verifiedAt: now }, $unset: { codeHash: "" } },
        { session }
      );
      if (consumed.modifiedCount !== 1) throw new Error("MOBILE_MONEY_CHALLENGE_ALREADY_USED");
      const accounts = db.collection("seller_payout_accounts");
      const updated = await accounts.updateOne(
        { userId: user._id, method: "mobile_money", provider: challenge.provider, status: "pending_verification", "encryptedDetails.ciphertext": challenge.accountCiphertext },
        { $set: { status: "phone_control_verified_pending_ownership", verificationProvider: "arkesel_sms", phoneControlVerifiedAt: now, lastVerificationResult: "phone_control_verified_pending_ownership", updatedAt: now } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("PAYOUT_DESTINATION_CHANGED_DURING_VERIFICATION");
      await db.collection("seller_payout_account_events").insertOne({
        action: "seller_payout_phone_control_verified",
        userId: user._id,
        actorId: user._id,
        method: "mobile_money",
        provider: challenge.provider,
        accountNumberLast4: String(challenge.phone || "").slice(-4),
        status: "phone_control_verified_pending_ownership",
        verificationProvider: "arkesel_sms",
        reason: "phone_control_verified_wallet_ownership_unconfirmed",
        createdAt: now
      }, { session });
    });
  } catch {
    return errorResponse("Verification could not be recorded safely. If you changed the payout details, request a new code.", 409);
  } finally {
    await session.endSession();
  }

  return NextResponse.json({
    ok: true,
    status: "phone_control_verified_pending_ownership",
    message: "Phone control verified by SMS. Wallet ownership remains unconfirmed; this destination cannot receive payouts yet."
  }, { headers: NO_STORE });
}
