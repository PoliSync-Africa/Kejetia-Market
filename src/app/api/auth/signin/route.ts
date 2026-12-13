import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { cleanEmail, cleanPhone, createSession, destroySession, verifyPassword } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { createAccountMfaChallenge, setAccountMfaChallengeCookie } from "@/lib/account-mfa";
import { clearAccountAuthFailures, getAccountLockout, recordAccountAuthFailure } from "@/lib/account-lockouts";
import { recordSecurityEvent } from "@/lib/security-event-tracker";

export const dynamic = "force-dynamic";

const SIGNIN_WINDOW_MS = 15 * 60 * 1000;

async function consumeSigninAttempt(db: Awaited<ReturnType<typeof getDatabase>>, key: string, limit: number, now: Date) {
  const cutoff = new Date(now.getTime() - SIGNIN_WINDOW_MS);
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("auth_rate_limits");
  const record = await limits.findOneAndUpdate(
    { key },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
        expiresAt: new Date(now.getTime() + SIGNIN_WINDOW_MS)
      }
    }],
    { upsert: true, returnDocument: "after", projection: { count: 1 } }
  );
  return Number(record?.count || 0) <= limit;
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503 });

  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const identifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  // Super Admin has a separate privileged identity and login route. The normal
  // user endpoint must not accept role selectors or privileged-account hints.
  if (Object.prototype.hasOwnProperty.call(body, "requiredRole") || Object.prototype.hasOwnProperty.call(body, "role")) {
    return NextResponse.json({ error: "Role selection is not supported on standard sign-in." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (!identifier || !password) return NextResponse.json({ error: "Identifier and password are required." }, { status: 400 });

  const emailCandidate = cleanEmail(identifier);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate) ? emailCandidate : "";
  const phone = cleanPhone(identifier);
  if (!email && !phone) {
    return NextResponse.json({ error: "Enter your email address or a phone number in the exact format +233xxxxxxxxx." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const db = await getDatabase();
  const now = new Date();
  const identifierKey = createHash("sha256").update(`identifier:${email || phone}`).digest("hex");
  const clientIp = getTrustedClientIp(request);
  // Production sign-in must arrive with a valid Cloudflare visitor IP. This avoids
  // putting unrelated visitors into one shared "unknown" bucket or silently
  // disabling the IP limit when the edge header is absent or malformed.
  if (process.env.NODE_ENV === "production" && !clientIp) {
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again shortly." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  const [identifierAllowed, ipAllowed] = await Promise.all([
    consumeSigninAttempt(db, identifierKey, 10, now),
    clientIp
      ? consumeSigninAttempt(db, createHash("sha256").update(`ip:${clientIp}`).digest("hex"), 30, now)
      : Promise.resolve(true)
  ]);
  const user = await db.collection("users").findOne({ $or: [{ email }, { phone }] });
  if (!identifierAllowed || !ipAllowed) {
    await recordSecurityEvent(db, { type: "auth.rate_limited", severity: "high", request, actorIdentifier: user ? String(user._id) : (email || phone), httpStatus: 429, dedupeWindowMs: !identifierAllowed ? SIGNIN_WINDOW_MS : 60_000, details: { identifierLimitExceeded: !identifierAllowed, networkLimitExceeded: !ipAllowed } });
    return NextResponse.json({ error: "Too many sign-in attempts. Please wait 15 minutes before trying again." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } });
  }
  // Key by immutable account ID when it exists, so switching between verified
  // email and phone cannot bypass the same account's lockout.
  const accountLockoutKey = createHash("sha256")
    .update(user ? `user-account:${String(user._id)}` : `unknown-identifier:${email || phone}`)
    .digest("hex");
  const lockout = await getAccountLockout(db, accountLockoutKey, now);
  if (lockout.locked) {
    await recordSecurityEvent(db, { type: "auth.account_locked", severity: "high", request, actorIdentifier: user ? String(user._id) : (email || phone), httpStatus: 423, dedupeWindowMs: SIGNIN_WINDOW_MS });
    return NextResponse.json(
      { error: "Too many failed sign-in attempts. Try again after the temporary account lockout expires." },
      { status: 423, headers: { "Cache-Control": "no-store", "Retry-After": String(lockout.retryAfterSeconds) } }
    );
  }

  const deletionPending = Boolean(user?.deletionRequestedAt && user?.scheduledDeletionAt && new Date(user.scheduledDeletionAt).getTime() > Date.now());
  // A pending deletion may be cancelled only when this flow explicitly marked
  // the lock as deletion-related. A generic disabled/suspended account must
  // never regain access merely because a deletion timestamp also exists.
  const accountSuspended = Boolean(user?.suspendedAt || user?.accountGovernance?.status === "suspended");
  const deletionRestricted = Boolean(user?.deletionRequestedAt && user?.scheduledDeletionAt);
  const cancellableDeletion = Boolean(deletionPending && user?.disabledByAccountDeletion === true && !accountSuspended);
  // Suspension and expired/inconsistent deletion restrictions are independent
  // enforcement states and can never be cleared by the self-service path.
  if (accountSuspended || (deletionRestricted && !cancellableDeletion)) {
    return NextResponse.json({ error: "This account is restricted. Contact support if you believe this is a mistake." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const passwordValid = Boolean(user && typeof user.passwordHash === "string" && await verifyPassword(password, user.passwordHash));
  if (!user || !passwordValid) {
    await recordAccountAuthFailure(db, accountLockoutKey, now);
    const updatedLockout = await getAccountLockout(db, accountLockoutKey, now);
    if (updatedLockout.locked) {
      await recordSecurityEvent(db, { type: "auth.login_failed", severity: "medium", request, actorIdentifier: user ? String(user._id) : (email || phone), httpStatus: 423, details: { lockoutTriggered: true } });
      await recordSecurityEvent(db, { type: "auth.account_locked", severity: "high", request, actorIdentifier: user ? String(user._id) : (email || phone), httpStatus: 423, dedupeWindowMs: SIGNIN_WINDOW_MS });
      return NextResponse.json(
        { error: "Too many failed sign-in attempts. Your account is temporarily locked." },
        { status: 423, headers: { "Cache-Control": "no-store", "Retry-After": String(updatedLockout.retryAfterSeconds) } }
      );
    }
    await recordSecurityEvent(db, { type: "auth.login_failed", severity: "medium", request, actorIdentifier: user ? String(user._id) : (email || phone), httpStatus: 401 });
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (user && user.disabledAt && !cancellableDeletion) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  await clearAccountAuthFailures(db, accountLockoutKey);

  const legacyUnverifiedAdvertiser =
    user.advertiserAccount === true &&
    typeof user.email === "string" &&
    user.verified !== true &&
    !user.emailVerifiedAt;
  // Do not create a normal marketplace session for a privileged or legacy
  // admin identity, and never downgrade it to a buyer/seller role as a fallback.
  if (user.role === "admin" || user.role === "super_admin") {
    return NextResponse.json({
      error: "This is a privileged account. Use the designated administrative sign-in; the account role has not been changed."
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if ((user.emailVerificationRequired === true && !user.emailVerifiedAt) || legacyUnverifiedAdvertiser) {
    return NextResponse.json({
      requiresEmailVerification: true,
      email: user.email || null,
      error: "Verify your email before signing in. Check your inbox for the six-digit code."
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (!["buyer", "seller", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "This account requires administrator review before access can be restored." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  // Accounts that enrolled a second factor receive only a short-lived challenge here;
  // a normal account session is issued by /api/account/mfa/verify after TOTP/recovery verification.
  if (user.accountMfaEnabledAt) {
    const challengeToken = await createAccountMfaChallenge(db, user._id, "password", now);
    await destroySession();
    await destroySuperAdminSession();
    const response = NextResponse.json({ mfaRequired: true }, { headers: { "Cache-Control": "no-store" } });
    setAccountMfaChallengeCookie(response, challengeToken);
    await recordSecurityEvent(db, {
      type: "auth.password_accepted_mfa_required",
      severity: "info",
      request,
      actorIdentifier: String(user._id),
      httpStatus: 200
    });
    return response;
  }

  // Reactivation and deletion cancellation are deliberately deferred until after
  // the MFA challenge return above. MFA-enabled accounts are restored only by
  // /api/account/mfa/verify after the second factor has been validated.
  if (!user.accountMfaEnabledAt && (user.deactivatedAt || cancellableDeletion)) {
    const unsetFields: Record<string, ""> = { deactivatedAt: "" };
    if (cancellableDeletion) {
      unsetFields.deletionRequestedAt = "";
      unsetFields.scheduledDeletionAt = "";
      unsetFields.disabledAt = "";
      unsetFields.disabledByAccountDeletion = "";
    }
    await db.collection("users").updateOne(
      { _id: user._id },
      { $unset: unsetFields, $set: { updatedAt: now } }
    );
    if (cancellableDeletion) await db.collection("account_lifecycle_events").insertOne({ userId: user._id, action: "deletion_cancelled_by_signin", createdAt: now });
  }

  // A successful standard-account login must revoke any privileged session in this browser.
  await destroySuperAdminSession();
  await createSession(user._id);
  await recordSecurityEvent(db, { type: "auth.login_success", severity: "info", request, actorIdentifier: String(user._id), httpStatus: 200 });
  return NextResponse.json({
    user: {
      id: user._id.toString(),
      firstName: user.firstName,
      surname: user.surname,
      email: user.email || null,
      phone: user.phone || null,
      role: user.role,
      businessType: user.businessType || null,
      profilePhotoUrl: typeof user.profilePhotoUrl === "string" ? user.profilePhotoUrl : null,
      staffPermissions: Array.isArray(user.staffPermissions) ? user.staffPermissions.filter((permission: unknown) => permission === "advertising:review") : [],
      sellerStatus: user.sellerStatus || "not_seller",
      advertiserAccount: Boolean(user.advertiserAccount)
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
