import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { destroySession, getCurrentUser, verifyPassword } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import {
  assertAccountMfaEncryptionConfigured,
  createAccountMfaOtpAuthUri,
  decryptAccountMfaSecret,
  encryptAccountMfaSecret,
  generateAccountMfaRecoveryCodes,
  generateAccountMfaSecret,
  hashAccountMfaRecoveryCode,
  matchingAccountMfaTotpCounter,
  isTrustedAccountMfaOrigin
} from "@/lib/account-mfa";
import { recordSecurityEvent } from "@/lib/security-event-tracker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const MFA_WINDOW_MS = 15 * 60 * 1000;
const SETUP_TTL_MS = 10 * 60 * 1000;

function errorResponse(error: string, status: number, retryAfter?: string) {
  return NextResponse.json(
    { error },
    { status, headers: { ...NO_STORE, ...(retryAfter ? { "Retry-After": retryAfter } : {}) } }
  );
}

export async function POST(request: Request) {
  if (!isTrustedAccountMfaOrigin(request)) return errorResponse("Invalid request origin.", 403);
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in again to manage account authenticator MFA.", 401);

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok") return errorResponse("Invalid request body.", 400);
  const action = typeof parsed.value.action === "string" ? parsed.value.action : "";
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return errorResponse("Authenticator settings are temporarily unavailable. Please try again shortly.", 503, "60");
  }
  const db = await getDatabase();
  const now = new Date();
  const rateKey = createHash("sha256").update("account-mfa-setup:" + user._id.toString()).digest("hex");
  const ipKey = createHash("sha256").update("account-mfa-setup-ip:" + (trustedIp || "development")).digest("hex");
  const [accountAllowed, ipAllowed] = await Promise.all([
    consumeAuthRateLimit(db, rateKey, 10, MFA_WINDOW_MS, now),
    consumeAuthRateLimit(db, ipKey, 30, MFA_WINDOW_MS, now)
  ]);
  if (!accountAllowed || !ipAllowed) {
    return errorResponse("Too many authenticator setup attempts. Try again in 15 minutes.", 429, "900");
  }

  if (action === "start") {
    const currentPassword = typeof parsed.value.currentPassword === "string" ? parsed.value.currentPassword : "";
    if (!currentPassword || currentPassword.length > 128) return errorResponse("Enter your current account password to begin setup.", 400);
    const account = await db.collection("users").findOne(
      { _id: user._id },
      { projection: { passwordHash: 1, accountMfaEnabledAt: 1 } }
    );
    if (!account || typeof account.passwordHash !== "string") {
      return errorResponse("Set an account password before enabling authenticator MFA. Use password recovery if this account uses Google sign-in only.", 400);
    }
    if (account.accountMfaEnabledAt) return errorResponse("Authenticator MFA is already enabled.", 409);
    if (!(await verifyPassword(currentPassword, account.passwordHash))) {
      await recordSecurityEvent(db, {
        type: "auth.account_mfa_setup_failed",
        severity: "medium",
        request,
        actorIdentifier: user._id.toString(),
        httpStatus: 403
      });
      return errorResponse("Your current password could not be verified.", 403);
    }

    let secret: string;
    let encryptedSecret: string;
    try {
      assertAccountMfaEncryptionConfigured();
      secret = generateAccountMfaSecret();
      encryptedSecret = encryptAccountMfaSecret(secret, user._id.toString());
    } catch {
      return errorResponse("Authenticator encryption is not securely configured on the server. Contact support.", 503);
    }

    const updated = await db.collection("users").updateOne(
      { _id: user._id, accountMfaEnabledAt: { $exists: false } },
      {
        $set: {
          accountMfaSetupSecretEncrypted: encryptedSecret,
          accountMfaSetupExpiresAt: new Date(now.getTime() + SETUP_TTL_MS),
          accountMfaSetupAttempts: 0,
          accountMfaSetupStartedAt: now
        }
      }
    );
    if (updated.modifiedCount !== 1) return errorResponse("Authenticator MFA is already enabled or setup could not be started. Refresh and try again.", 409);
    return NextResponse.json({
      setupRequired: true,
      secret,
      otpauthUri: createAccountMfaOtpAuthUri(secret, user.email || user._id.toString()),
      expiresInSeconds: SETUP_TTL_MS / 1000
    }, { headers: NO_STORE });
  }

  if (action !== "confirm") return errorResponse("Unsupported authenticator action.", 400);
  const code = typeof parsed.value.code === "string" ? parsed.value.code.trim() : "";
  if (!/^\d{6}$/.test(code)) return errorResponse("Enter the six-digit code from your authenticator app.", 400);

  const account = await db.collection("users").findOne({ _id: user._id });
  if (!account || account.accountMfaEnabledAt) return errorResponse("Authenticator setup is not available for this account.", 409);
  if (
    typeof account.accountMfaSetupSecretEncrypted !== "string" ||
    !(account.accountMfaSetupExpiresAt instanceof Date) ||
    account.accountMfaSetupExpiresAt.getTime() <= now.getTime()
  ) {
    await db.collection("users").updateOne(
      { _id: user._id, accountMfaEnabledAt: { $exists: false } },
      { $unset: { accountMfaSetupSecretEncrypted: "", accountMfaSetupExpiresAt: "", accountMfaSetupAttempts: "", accountMfaSetupStartedAt: "" } }
    );
    return errorResponse("Authenticator setup expired. Start setup again.", 410);
  }
  if (Number(account.accountMfaSetupAttempts || 0) >= 5) {
    await db.collection("users").updateOne(
      { _id: user._id, accountMfaSetupSecretEncrypted: account.accountMfaSetupSecretEncrypted },
      { $unset: { accountMfaSetupSecretEncrypted: "", accountMfaSetupExpiresAt: "", accountMfaSetupAttempts: "", accountMfaSetupStartedAt: "" } }
    );
    return errorResponse("Too many setup codes were incorrect. Start setup again.", 429, "600");
  }

  // Claim one of the five allowed code attempts atomically, before TOTP
  // verification. Parallel requests cannot bypass the attempt ceiling.
  const attemptClaim = await db.collection("users").updateOne(
    {
      _id: user._id,
      accountMfaEnabledAt: { $exists: false },
      accountMfaSetupSecretEncrypted: account.accountMfaSetupSecretEncrypted,
      accountMfaSetupExpiresAt: { $gt: now },
      accountMfaSetupAttempts: { $lt: 5 }
    },
    { $inc: { accountMfaSetupAttempts: 1 } }
  );
  if (attemptClaim.modifiedCount !== 1) {
    const latest = await db.collection("users").findOne(
      { _id: user._id },
      { projection: { accountMfaSetupAttempts: 1, accountMfaSetupSecretEncrypted: 1 } }
    );
    if (Number(latest?.accountMfaSetupAttempts || 0) >= 5) {
      await db.collection("users").updateOne(
        { _id: user._id, accountMfaSetupSecretEncrypted: account.accountMfaSetupSecretEncrypted },
        { $unset: { accountMfaSetupSecretEncrypted: "", accountMfaSetupExpiresAt: "", accountMfaSetupAttempts: "", accountMfaSetupStartedAt: "" } }
      );
      return errorResponse("Too many setup codes were incorrect. Start setup again.", 429, "600");
    }
    return errorResponse("Authenticator setup changed during verification. Start setup again.", 409);
  }

  let counter: number | null;
  try {
    const secret = decryptAccountMfaSecret(account.accountMfaSetupSecretEncrypted, user._id.toString());
    counter = matchingAccountMfaTotpCounter(secret, code, now.getTime());
  } catch {
    return errorResponse("Authenticator setup could not be verified securely. Contact support.", 503);
  }
  if (counter === null) {
    const current = await db.collection("users").findOne(
      { _id: user._id },
      { projection: { accountMfaSetupAttempts: 1 } }
    );
    if (Number(current?.accountMfaSetupAttempts || 0) >= 5) {
      await db.collection("users").updateOne(
        { _id: user._id, accountMfaSetupSecretEncrypted: account.accountMfaSetupSecretEncrypted },
        { $unset: { accountMfaSetupSecretEncrypted: "", accountMfaSetupExpiresAt: "", accountMfaSetupAttempts: "", accountMfaSetupStartedAt: "" } }
      );
      return errorResponse("Too many setup codes were incorrect. Start setup again.", 429, "600");
    }
    return errorResponse("That authenticator code is invalid. Check your device clock and try again.", 401);
  }

  const recoveryCodes = generateAccountMfaRecoveryCodes();
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const changed = await db.collection("users").updateOne(
        {
          _id: user._id,
          accountMfaEnabledAt: { $exists: false },
          accountMfaSetupSecretEncrypted: account.accountMfaSetupSecretEncrypted,
          accountMfaSetupExpiresAt: { $gt: now }
        },
        {
          $set: {
            accountMfaEnabledAt: now,
            accountMfaSecretEncrypted: account.accountMfaSetupSecretEncrypted,
            accountMfaRecoveryCodeHashes: recoveryCodes.map(hashAccountMfaRecoveryCode),
            accountMfaLastUsedCounter: counter,
            accountMfaLastUsedAt: now,
            updatedAt: now
          },
          $unset: {
            accountMfaSetupSecretEncrypted: "",
            accountMfaSetupExpiresAt: "",
            accountMfaSetupAttempts: "",
            accountMfaSetupStartedAt: ""
          }
        },
        { session }
      );
      if (changed.modifiedCount !== 1) throw new Error("ACCOUNT_MFA_SETUP_CONFLICT");
      await db.collection("sessions").deleteMany({ userId: user._id }, { session });
      await db.collection("account_mfa_login_challenges").deleteMany({ userId: user._id }, { session });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_MFA_SETUP_CONFLICT") {
      return errorResponse("Authenticator setup changed during this request. Refresh and try again.", 409);
    }
    return errorResponse("Authenticator MFA could not be enabled safely. Your setup may still be available; please try again.", 503);
  } finally {
    await session.endSession();
  }

  await recordSecurityEvent(db, {
    type: "auth.account_mfa_enabled",
    severity: "high",
    request,
    actorIdentifier: user._id.toString(),
    httpStatus: 200,
    details: { recoveryCodeCount: recoveryCodes.length }
  });
  await destroySession();
  await destroySuperAdminSession();
  return NextResponse.json({
    enabled: true,
    recoveryCodes,
    message: "Authenticator MFA is enabled. Save these recovery codes now; each can be used once. All existing sessions were signed out."
  }, { headers: NO_STORE });
}
