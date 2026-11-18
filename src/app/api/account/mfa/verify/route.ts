import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { createSession, destroySession } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import {
  ACCOUNT_MFA_CHALLENGE_COOKIE,
  clearAccountMfaChallengeCookie,
  hashAccountMfaChallengeToken,
  verifyAndConsumeAccountMfaCode,
  isTrustedAccountMfaOrigin,
  type AccountMfaRecord
} from "@/lib/account-mfa";
import { recordSecurityEvent } from "@/lib/security-event-tracker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const WINDOW_MS = 15 * 60 * 1000;

function errorResponse(message: string, status: number, retryAfter?: string) {
  const response = NextResponse.json(
    { error: message },
    { status, headers: { ...NO_STORE, ...(retryAfter ? { "Retry-After": retryAfter } : {}) } }
  );
  return response;
}

function isAccountRestrictedForMfa(account: AccountMfaRecord | null, now: Date): boolean {
  if (!account) return true;
  const deletionPending = Boolean(
    account.deletionRequestedAt &&
    account.scheduledDeletionAt &&
    new Date(account.scheduledDeletionAt).getTime() > now.getTime()
  );
  const cancellableDeletion = Boolean(deletionPending && account.disabledByAccountDeletion === true);
  const deletionRestricted = Boolean(account.deletionRequestedAt && account.scheduledDeletionAt);
  return Boolean(
    (account.disabledAt && !cancellableDeletion) ||
    account.suspendedAt ||
    account.accountGovernance?.status === "suspended" ||
    (deletionRestricted && !cancellableDeletion) ||
    (account.emailVerificationRequired === true && !account.emailVerifiedAt) ||
    (account.advertiserAccount === true && typeof account.email === "string" && account.verified !== true && !account.emailVerifiedAt)
  );
}

export async function POST(request: Request) {
  if (!isTrustedAccountMfaOrigin(request)) return errorResponse("Invalid request origin.", 403);
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);
  const store = await cookies();
  const token = store.get(ACCOUNT_MFA_CHALLENGE_COOKIE)?.value;
  if (!token || token.length > 128) {
    return clearAccountMfaChallengeCookie(errorResponse("Your authenticator sign-in has expired. Sign in again.", 401));
  }

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok") return errorResponse("Invalid verification request.", 400);
  const code = typeof parsed.value.code === "string" ? parsed.value.code.trim() : "";
  if (!code || code.length > 64) return errorResponse("Enter your six-digit authenticator code or an unused recovery code.", 400);

  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return errorResponse("Authenticator sign-in is temporarily unavailable. Please try again shortly.", 503, "60");
  }

  const db = await getDatabase();
  const now = new Date();
  const tokenHash = hashAccountMfaChallengeToken(token);
  const challenges = db.collection("account_mfa_login_challenges");
  const challengeRecord = await challenges.findOne(
    { tokenHash, expiresAt: { $gt: now } },
    { projection: { userId: 1 } }
  );
  if (!challengeRecord?.userId) {
    await challenges.deleteOne({ tokenHash });
    return clearAccountMfaChallengeCookie(errorResponse("Your authenticator sign-in has expired. Sign in again.", 401));
  }

  const challengeRateKey = createHash("sha256").update("account-mfa-challenge:" + tokenHash).digest("hex");
  const accountRateKey = createHash("sha256").update("account-mfa-account:" + challengeRecord.userId.toString()).digest("hex");
  const ipRateKey = createHash("sha256").update("account-mfa-ip:" + (trustedIp || "development")).digest("hex");
  const [challengeAllowed, accountAllowed, ipAllowed] = await Promise.all([
    consumeAuthRateLimit(db, challengeRateKey, 10, WINDOW_MS, now),
    consumeAuthRateLimit(db, accountRateKey, 10, WINDOW_MS, now),
    consumeAuthRateLimit(db, ipRateKey, 30, WINDOW_MS, now)
  ]);
  if (!challengeAllowed || !accountAllowed || !ipAllowed) {
    await recordSecurityEvent(db, {
      type: "auth.account_mfa_rate_limited",
      severity: "high",
      request,
      actorIdentifier: challengeRecord.userId.toString(),
      httpStatus: 429,
      details: { challengeLimitExceeded: !challengeAllowed, accountLimitExceeded: !accountAllowed, networkLimitExceeded: !ipAllowed }
    });
    return errorResponse("Too many authenticator attempts. Please wait 15 minutes before trying again.", 429, "900");
  }

  const claimToken = randomBytes(16).toString("hex");
  const claimed = await challenges.updateOne(
    {
      tokenHash,
      expiresAt: { $gt: now },
      attempts: { $lt: 5 },
      claimToken: { $exists: false }
    },
    { $set: { claimToken, claimedAt: now } }
  );
  if (claimed.modifiedCount !== 1) {
    const current = await challenges.findOne({ tokenHash }, { projection: { expiresAt: 1, attempts: 1 } });
    if (!current || !(current.expiresAt instanceof Date) || current.expiresAt.getTime() <= now.getTime() || Number(current.attempts || 0) >= 5) {
      await challenges.deleteOne({ tokenHash });
      return clearAccountMfaChallengeCookie(errorResponse("Your authenticator sign-in has expired. Sign in again.", 401));
    }
    return errorResponse("Another verification is already in progress. Try again in a moment.", 409);
  }

  const challenge = await challenges.findOne({ tokenHash, claimToken });
  if (!challenge || !challenge.userId) {
    await challenges.deleteOne({ tokenHash });
    return clearAccountMfaChallengeCookie(errorResponse("Your authenticator sign-in has expired. Sign in again.", 401));
  }
  const account = await db.collection("users").findOne({
    _id: challenge.userId,
    role: { $in: ["buyer", "seller", "staff"] },
    accountMfaEnabledAt: { $exists: true }
  }) as AccountMfaRecord | null;
  const isRestricted = isAccountRestrictedForMfa(account, now);
  const cancellableDeletion = Boolean(
    account?.deletionRequestedAt &&
    account?.scheduledDeletionAt &&
    new Date(account.scheduledDeletionAt).getTime() > now.getTime() &&
    account.disabledByAccountDeletion === true &&
    !account.suspendedAt &&
    account.accountGovernance?.status !== "suspended"
  );
  const hasDeletionRestriction = Boolean(account?.deletionRequestedAt && account?.scheduledDeletionAt);
  const isRestricted = Boolean(
    account && (
      (account.disabledAt && !cancellableDeletion) ||
      account.suspendedAt ||
      account.accountGovernance?.status === "suspended" ||
      (hasDeletionRestriction && !cancellableDeletion) ||
      (account.emailVerificationRequired === true && !account.emailVerifiedAt) ||
      (account.advertiserAccount === true && typeof account.email === "string" && account.verified !== true && !account.emailVerifiedAt)
    )
  );
  if (!account || isRestricted) {
    await challenges.deleteOne({ tokenHash, claimToken });
    return clearAccountMfaChallengeCookie(errorResponse("This account is unavailable or no longer has an active authenticator enrollment. Sign in again.", 401));
  }

  let valid = false;
  try {
    valid = await verifyAndConsumeAccountMfaCode(db, account, code, now);
  } catch {
    await challenges.updateOne({ tokenHash, claimToken }, { $unset: { claimToken: "", claimedAt: "" } });
    return errorResponse("Authenticator verification is temporarily unavailable. Please try again.", 503);
  }

  if (!valid) {
    await challenges.updateOne(
      { tokenHash, claimToken, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 }, $unset: { claimToken: "", claimedAt: "" } }
    );
    const latest = await challenges.findOne({ tokenHash }, { projection: { attempts: 1 } });
    const exhausted = Number(latest?.attempts || 0) >= 5;
    if (exhausted) {
      await challenges.deleteOne({ tokenHash });
      await recordSecurityEvent(db, {
        type: "auth.account_mfa_challenge_exhausted",
        severity: "high",
        request,
        actorIdentifier: account._id.toString(),
        httpStatus: 429
      });
      return clearAccountMfaChallengeCookie(errorResponse("Too many incorrect codes. Sign in again to start a new attempt.", 429, "300"));
    }
    await recordSecurityEvent(db, {
      type: "auth.account_mfa_failed",
      severity: "medium",
      request,
      actorIdentifier: account._id.toString(),
      httpStatus: 401
    });
    return errorResponse("The authenticator or recovery code is invalid or already used.", 401);
  }

  const latestAccount = await db.collection("users").findOne({
    _id: account._id,
    role: { $in: ["buyer", "seller", "staff"] },
    accountMfaEnabledAt: { $exists: true }
  }) as AccountMfaRecord | null;
  if (isAccountRestrictedForMfa(latestAccount, new Date())) {
    await challenges.deleteOne({ tokenHash, claimToken });
    return clearAccountMfaChallengeCookie(errorResponse("This account is unavailable or no longer eligible for sign-in. Contact support if you believe this is a mistake.", 401));
  }

  const consumedChallenge = await challenges.deleteOne({ tokenHash, claimToken });
  if (consumedChallenge.deletedCount !== 1) {
    return clearAccountMfaChallengeCookie(errorResponse("Your authenticator challenge was already used. Sign in again.", 409));
  }

  const deletionPending = Boolean(
    latestAccount?.deletionRequestedAt &&
    latestAccount?.scheduledDeletionAt &&
    new Date(latestAccount.scheduledDeletionAt).getTime() > now.getTime()
  );
  const cancellableDeletion = Boolean(deletionPending && latestAccount?.disabledByAccountDeletion === true);
  const unsetFields: Record<string, ""> = {};
  if (latestAccount?.deactivatedAt) unsetFields.deactivatedAt = "";
  if (cancellableDeletion) {
    unsetFields.deletionRequestedAt = "";
    unsetFields.scheduledDeletionAt = "";
    unsetFields.disabledAt = "";
    unsetFields.disabledByAccountDeletion = "";
  }
  if (Object.keys(unsetFields).length > 0) {
    const lifecycleFilter = {
      _id: latestAccount!._id,
      accountMfaEnabledAt: { $exists: true },
      "accountGovernance.status": { $ne: "suspended" },
      $and: [
        { $or: [{ suspendedAt: { $exists: false } }, { suspendedAt: null }] },
        ...(cancellableDeletion ? [{
          disabledByAccountDeletion: true,
          deletionRequestedAt: latestAccount!.deletionRequestedAt!,
          scheduledDeletionAt: { $gt: now }
        }] : [
          { $or: [{ disabledAt: { $exists: false } }, { disabledAt: null }] },
          { $or: [{ deletionRequestedAt: { $exists: false } }, { deletionRequestedAt: null }] }
        ]),
        ...(latestAccount!.deactivatedAt ? [{ deactivatedAt: latestAccount!.deactivatedAt }] : [])
      ]
    };
    const restored = await db.collection("users").updateOne(
      lifecycleFilter,
      { $unset: unsetFields, $set: { updatedAt: now } }
    );
    if (restored.matchedCount !== 1) {
      return clearAccountMfaChallengeCookie(errorResponse("Account status changed during verification. Sign in again or contact support.", 409));
    }
    if (cancellableDeletion) {
      await db.collection("account_lifecycle_events").insertOne({
        userId: latestAccount!._id,
  // Account lifecycle recovery is permitted only after the second factor succeeds.
  // Re-read state and condition the write so concurrent suspension/deletion changes
  // cannot be cleared by this sign-in attempt.
  const latestAccount = await db.collection("users").findOne({
    _id: account._id,
    role: { $in: ["buyer", "seller", "staff"] },
    accountMfaEnabledAt: { $exists: true }
  }) as AccountMfaRecord | null;
  const latestDeletionPending = Boolean(
    latestAccount?.deletionRequestedAt &&
    latestAccount?.scheduledDeletionAt &&
    new Date(latestAccount.scheduledDeletionAt).getTime() > now.getTime() &&
    latestAccount.disabledByAccountDeletion === true
  );
  if (
    !latestAccount ||
    latestAccount.suspendedAt ||
    latestAccount.accountGovernance?.status === "suspended" ||
    (latestAccount.disabledAt && !latestDeletionPending) ||
    ((latestAccount.deletionRequestedAt && latestAccount.scheduledDeletionAt) && !latestDeletionPending) ||
    (latestAccount.emailVerificationRequired === true && !latestAccount.emailVerifiedAt) ||
    (latestAccount.advertiserAccount === true && typeof latestAccount.email === "string" && latestAccount.verified !== true && !latestAccount.emailVerifiedAt)
  ) {
    return clearAccountMfaChallengeCookie(errorResponse("This account is restricted and cannot be restored through sign-in. Contact support if you believe this is a mistake.", 403));
  }

  const lifecycleFilter: Record<string, unknown> = {
    _id: latestAccount._id,
    accountMfaEnabledAt: latestAccount.accountMfaEnabledAt,
    role: { $in: ["buyer", "seller", "staff"] },
    $and: [
      { $or: [{ suspendedAt: { $exists: false } }, { suspendedAt: null }] },
      { "accountGovernance.status": { $ne: "suspended" } }
    ]
  };
  if (latestDeletionPending) {
    Object.assign(lifecycleFilter, {
      deletionRequestedAt: latestAccount.deletionRequestedAt,
      scheduledDeletionAt: latestAccount.scheduledDeletionAt,
      disabledByAccountDeletion: true,
      disabledAt: latestAccount.disabledAt
    });
  } else {
    Object.assign(lifecycleFilter, {
      $nor: [{ deletionRequestedAt: { $exists: true }, scheduledDeletionAt: { $exists: true } }]
    });
  }
  const unsetLifecycle: Record<string, ""> = {};
  if (latestAccount.deactivatedAt) unsetLifecycle.deactivatedAt = "";
  if (latestDeletionPending) {
    unsetLifecycle.deletionRequestedAt = "";
    unsetLifecycle.scheduledDeletionAt = "";
    unsetLifecycle.disabledAt = "";
    unsetLifecycle.disabledByAccountDeletion = "";
  }
  if (Object.keys(unsetLifecycle).length > 0) {
    const restored = await db.collection("users").updateOne(
      lifecycleFilter,
      { $unset: unsetLifecycle, $set: { updatedAt: now } }
    );
    if (restored.modifiedCount !== 1) {
      return clearAccountMfaChallengeCookie(errorResponse("Account status changed during verification. Sign in again or contact support.", 409));
    }
    if (latestDeletionPending) {
      await db.collection("account_lifecycle_events").insertOne({
        userId: latestAccount._id,
        action: "deletion_cancelled_by_signin",
        createdAt: now
      });
    }
  }

  try {
    await destroySuperAdminSession();
    await destroySession();
    await createSession(latestAccount._id, { mfaVerified: true });
  } catch {
    return clearAccountMfaChallengeCookie(errorResponse("Verification succeeded, but a sign-in session could not be created. Sign in again.", 503));
  }

  await recordSecurityEvent(db, {
    type: "auth.account_mfa_verified",
    severity: "info",
    request,
    actorIdentifier: latestAccount._id.toString(),
    httpStatus: 200
  });
  const response = NextResponse.json({
    ok: true,
    user: {
      id: latestAccount._id.toString(),
      firstName: "firstName" in latestAccount ? latestAccount.firstName : undefined,
      surname: "surname" in latestAccount ? latestAccount.surname : undefined,
      email: latestAccount.email || null,
      role: "role" in latestAccount ? latestAccount.role : undefined
    }
  }, { headers: NO_STORE });
  return clearAccountMfaChallengeCookie(response);
}
