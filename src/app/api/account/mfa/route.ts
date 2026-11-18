import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { destroySession, getCurrentUser, verifyPassword } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import {
  decryptAccountMfaSecret,
  hashAccountMfaRecoveryCode,
  matchingAccountMfaTotpCounter
} from "@/lib/account-mfa";
import { recordSecurityEvent } from "@/lib/security-event-tracker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const MFA_WINDOW_MS = 15 * 60 * 1000;

function errorResponse(error: string, status: number, retryAfter?: string) {
  return NextResponse.json(
    { error },
    { status, headers: { ...NO_STORE, ...(retryAfter ? { "Retry-After": retryAfter } : {}) } }
  );
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in to manage account authenticator MFA.", 401);
  const db = await getDatabase();
  const account = await db.collection("users").findOne(
    { _id: user._id },
    { projection: { accountMfaEnabledAt: 1, accountMfaRecoveryCodeHashes: 1, passwordHash: 1 } }
  );
  if (!account) return errorResponse("Account not found.", 404);
  return NextResponse.json({
    enabled: Boolean(account.accountMfaEnabledAt),
    recoveryCodesRemaining: Array.isArray(account.accountMfaRecoveryCodeHashes) ? account.accountMfaRecoveryCodeHashes.length : 0,
    passwordAvailable: typeof account.passwordHash === "string"
  }, { headers: NO_STORE });
}

export async function DELETE(request: Request) {
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in again to manage account authenticator MFA.", 401);

  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return errorResponse("Authenticator settings are temporarily unavailable. Please try again shortly.", 503, "60");
  }
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok") return errorResponse("Invalid request body.", 400);
  const currentPassword = typeof parsed.value.currentPassword === "string" ? parsed.value.currentPassword : "";
  const code = typeof parsed.value.code === "string" ? parsed.value.code.trim() : "";
  if (!currentPassword || currentPassword.length > 128 || !code || code.length > 64) {
    return errorResponse("Enter your current password and an authenticator or unused recovery code.", 400);
  }

  const db = await getDatabase();
  const account = await db.collection("users").findOne({ _id: user._id });
  if (!account || typeof account.passwordHash !== "string") {
    return errorResponse("Set an account password before disabling authenticator MFA. Use password recovery if needed.", 400);
  }
  const accountKey = createHash("sha256").update("account-mfa-disable:" + user._id.toString()).digest("hex");
  const ipKey = createHash("sha256").update("account-mfa-disable-ip:" + (trustedIp || "development")).digest("hex");
  const [accountAllowed, ipAllowed] = await Promise.all([
    consumeAuthRateLimit(db, accountKey, 6, MFA_WINDOW_MS),
    consumeAuthRateLimit(db, ipKey, 20, MFA_WINDOW_MS)
  ]);
  if (!accountAllowed || !ipAllowed) return errorResponse("Too many authenticator changes. Try again in 15 minutes.", 429, "900");
  if (!account.accountMfaEnabledAt || typeof account.accountMfaSecretEncrypted !== "string") {
    return errorResponse("Account authenticator MFA is not enabled.", 409);
  }
  if (!(await verifyPassword(currentPassword, account.passwordHash))) {
    await recordSecurityEvent(db, {
      type: "auth.account_mfa_disable_failed",
      severity: "medium",
      request,
      actorIdentifier: user._id.toString(),
      httpStatus: 403
    });
    return errorResponse("Your current password could not be verified.", 403);
  }

  const now = new Date();
  const encryptedSecret = account.accountMfaSecretEncrypted;
  let totpCounter: number | null = null;
  let recoveryCodeHash: string | null = null;
  try {
    if (/^\d{6}$/.test(code)) {
      const secret = decryptAccountMfaSecret(encryptedSecret, user._id.toString());
      totpCounter = matchingAccountMfaTotpCounter(secret, code, now.getTime());
      if (totpCounter !== null && typeof account.accountMfaLastUsedCounter === "number" && totpCounter <= account.accountMfaLastUsedCounter) {
        totpCounter = null;
      }
    } else {
      const normalized = code.replace(/[\s-]/g, "").toUpperCase();
      if (/^[A-F0-9]{24}$/.test(normalized)) recoveryCodeHash = hashAccountMfaRecoveryCode(normalized);
    }
  } catch {
    return errorResponse("Authenticator verification is temporarily unavailable. Contact support.", 503);
  }
  const validRecovery = Boolean(
    recoveryCodeHash &&
    Array.isArray(account.accountMfaRecoveryCodeHashes) &&
    account.accountMfaRecoveryCodeHashes.includes(recoveryCodeHash)
  );
  if (totpCounter === null && !validRecovery) {
    await recordSecurityEvent(db, {
      type: "auth.account_mfa_disable_failed",
      severity: "medium",
      request,
      actorIdentifier: user._id.toString(),
      httpStatus: 403
    });
    return errorResponse("The authenticator or recovery code is invalid or already used.", 403);
  }

  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const filter: Record<string, unknown> = {
        _id: user._id,
        accountMfaEnabledAt: account.accountMfaEnabledAt,
        accountMfaSecretEncrypted: encryptedSecret
      };
      const update: Record<string, unknown> = {
        $unset: {
          accountMfaEnabledAt: "",
          accountMfaSecretEncrypted: "",
          accountMfaRecoveryCodeHashes: "",
          accountMfaLastUsedCounter: "",
          accountMfaLastUsedAt: "",
          accountMfaSetupSecretEncrypted: "",
          accountMfaSetupExpiresAt: "",
          accountMfaSetupAttempts: ""
        },
        $set: { updatedAt: now }
      };
      if (totpCounter !== null) {
        filter.$or = [
          { accountMfaLastUsedCounter: { $exists: false } },
          { accountMfaLastUsedCounter: { $lt: totpCounter } }
        ];
      } else if (recoveryCodeHash) {
        filter.accountMfaRecoveryCodeHashes = recoveryCodeHash;
      }
      const changed = await db.collection("users").updateOne(filter, update, { session });
      if (changed.modifiedCount !== 1) throw new Error("ACCOUNT_MFA_DISABLE_CONFLICT");
      await db.collection("sessions").deleteMany({ userId: user._id }, { session });
      await db.collection("account_mfa_login_challenges").deleteMany({ userId: user._id }, { session });
      await db.collection("security_events").insertOne({
        type: "auth.account_mfa_disabled",
        severity: "high",
        route: "/api/account/mfa",
        method: "DELETE",
        httpStatus: 200,
        actorFingerprint: createHash("sha256").update(user._id.toString()).digest("hex"),
        details: { recoveryCodeUsed: totpCounter === null },
        createdAt: now
      }, { session });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_MFA_DISABLE_CONFLICT") {
      return errorResponse("Authenticator settings changed during this request. Refresh and try again.", 409);
    }
    return errorResponse("Authenticator MFA could not be disabled. Please try again.", 503);
  } finally {
    await session.endSession();
  }

  await destroySession();
  await destroySuperAdminSession();
  return NextResponse.json({
    ok: true,
    message: "Authenticator MFA disabled. All sessions were signed out; sign in again to continue."
  }, { headers: NO_STORE });
}
