import { createHash, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { hashSellerPhoneCode, normalizeGhanaMobilePhone, sendSellerPhoneVerificationSms } from "@/lib/seller-phone-verification";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

function getEncryptionKey() {
  const encoded = process.env.SELLER_PAYOUT_ENCRYPTION_KEY;
  if (!encoded) return null;
  const key = Buffer.from(encoded, "base64");
  return key.length === 32 && key.toString("base64") === encoded ? key : null;
}

function decryptPayoutDetails(encrypted: { iv: string; tag: string; ciphertext: string }, key: Buffer, userId: string) {
  const { createDecipheriv } = require("node:crypto") as typeof import("node:crypto");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encrypted.iv, "base64"));
  decipher.setAAD(Buffer.from(userId, "utf8"));
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(encrypted.ciphertext, "base64")), decipher.final()]).toString("utf8");
  return JSON.parse(plaintext) as { accountNumber?: unknown };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Authentication required.", 401);
  if (user.role !== "seller" || user.sellerStatus !== "approved") return errorResponse("Approved seller access required.", 403);

  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request too large.", 413);
  if (parsed.kind !== "ok") return errorResponse("Invalid request.", 400);

  const db = await getDatabase();
  const accounts = db.collection("seller_payout_accounts");
  const account = await accounts.findOne({ userId: user._id }, {
    projection: { method: 1, provider: 1, accountNumberLast4: 1, encryptedDetails: 1, status: 1, lastMobileMoneyVerificationAttemptAt: 1 }
  });
  if (!account || account.method !== "mobile_money") return errorResponse("Save a Mobile Money payout destination first.", 409);
  if (account.status !== "pending_verification") return errorResponse("This destination is not awaiting phone verification. Save the destination again or contact support.", 409);

  const key = getEncryptionKey();
  if (!key) return errorResponse("Payout account security is not configured. Contact support.", 503);
  let accountPhone: string | null = null;
  try {
    const details = decryptPayoutDetails(account.encryptedDetails, key, user._id.toString());
    accountPhone = normalizeGhanaMobilePhone(typeof details.accountNumber === "string" ? details.accountNumber : "");
  } catch {
    return errorResponse("Saved payout details could not be decrypted safely. Contact support.", 503);
  }
  if (!accountPhone) return errorResponse("The saved Mobile Money number is invalid. Update the destination before verifying.", 422);

  const now = new Date();
  const cutoff = new Date(now.getTime() - 60_000);
  const claimed = await accounts.updateOne({
    userId: user._id,
    method: "mobile_money",
    status: "pending_verification",
    "encryptedDetails.ciphertext": account.encryptedDetails.ciphertext,
    $or: [{ lastMobileMoneyVerificationAttemptAt: { $exists: false } }, { lastMobileMoneyVerificationAttemptAt: { $lte: cutoff } }]
  }, { $set: { lastMobileMoneyVerificationAttemptAt: now, updatedAt: now } });
  if (claimed.modifiedCount !== 1) {
    return NextResponse.json({ error: "Please wait at least 60 seconds before requesting another code." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) return errorResponse("Mobile verification is temporarily unavailable. Please retry shortly.", 503);
  const phoneKey = createHash("sha256").update("payout-mobile-money-phone:" + accountPhone).digest("hex");
  const ipKey = createHash("sha256").update("payout-mobile-money-ip:" + (trustedIp || "development")).digest("hex");
  if (!(await consumeAuthRateLimit(db, phoneKey, 3, 60 * 60_000, now)) || !(await consumeAuthRateLimit(db, ipKey, 10, 60 * 60_000, now))) {
    return NextResponse.json({ error: "Too many verification requests. Try again later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });
  }

  let codeHash: string;
  try {
    codeHash = hashSellerPhoneCode(String(randomInt(0, 1_000_000)).padStart(6, "0"));
  } catch {
    return errorResponse("Mobile verification is not configured securely. Contact support.", 503);
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  try {
    codeHash = hashSellerPhoneCode(code);
  } catch {
    return errorResponse("Mobile verification is not configured securely. Contact support.", 503);
  }

  const challengeId = randomUUID();
  const challenges = db.collection("seller_payout_mobile_money_challenges");
  await challenges.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "seller_payout_mobile_money_challenges_expiry" });
  await challenges.insertOne({
    _id: challengeId,
    userId: user._id,
    phone: accountPhone,
    provider: account.provider,
    accountCiphertext: account.encryptedDetails.ciphertext,
    codeHash,
    attempts: 0,
    createdAt: now,
    expiresAt: new Date(now.getTime() + 10 * 60_000)
  });

  const sent = await sendSellerPhoneVerificationSms(accountPhone, code);
  if (!sent.ok) {
    await challenges.deleteOne({ _id: challengeId });
    return errorResponse(sent.reason === "not_configured" ? "SMS verification is not configured. Contact support." : "We could not send the SMS. Check the saved mobile number and try again.", sent.reason === "not_configured" ? 503 : 502);
  }
  return NextResponse.json({ challengeId, expiresInSeconds: 600, message: "Verification code sent to the saved Mobile Money number. It expires in 10 minutes." }, { status: 201, headers: NO_STORE });
}
