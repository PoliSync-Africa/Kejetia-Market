import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { cleanEmail, destroySession, verifyPassword } from "@/lib/auth";
import {
  createSuperAdminMfaSetupSession,
  createSuperAdminSession
} from "@/lib/super-admin-auth";
import {
  assertSuperAdminMfaEncryptionConfigured,
  decryptSuperAdminMfaSecret,
  hashSuperAdminRecoveryCode,
  matchingSuperAdminTotpCounter
} from "@/lib/super-admin-mfa";
import { getDatabase } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { clearAccountAuthFailures, getAccountLockout, recordAccountAuthFailure } from "@/lib/account-lockouts";
import { recordSecurityEvent } from "@/lib/security-event-tracker";

const MAX_SIGN_IN_BODY_BYTES = 16 * 1024;

async function readBoundedJson(request: Request): Promise<Record<string, unknown> | null> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_SIGN_IN_BODY_BYTES) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_SIGN_IN_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export const dynamic = "force-dynamic";

type SuperAdminAccountRecord = {
  _id: "primary";
  email: string;
  status: string;
  passwordHash?: string;
  firstName?: string;
  surname?: string;
  mfaEnabled?: boolean;
  mfaSecretEncrypted?: string;
  mfaRecoveryCodeHashes?: string[];
  mfaLastUsedCounter?: number;
};

const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Super Admin authentication is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const body = await readBoundedJson(request);
  const email = cleanEmail(body?.email || body?.identifier);
  const password = typeof body?.password === "string" ? body.password : "";
  const mfaCode = typeof body?.mfaCode === "string" ? body.mfaCode.trim() : "";
  if (!email || !password || password.length > 128 || mfaCode.length > 64) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Super Admin sign-in is temporarily unavailable. Please try again shortly." }, {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" }
    });
  }
  const ip = trustedIp || "development";
  const emailKey = createHash("sha256").update("super-admin-email-failures:" + email + ":ip:" + ip).digest("hex");
  const ipKey = createHash("sha256").update("super-admin-ip:" + ip).digest("hex");
  // Keep a coarse IP ceiling on every request, but count the email bucket only
  // after a failed credential/MFA check. A visitor who merely knows the admin
  // email can no longer lock out the real administrator with unauthenticated spam.
  const ipAllowed = await consumeAuthRateLimit(db, ipKey, 30, WINDOW_MS, now);
  if (!ipAllowed) {
    await recordSecurityEvent(db, { type: "super_admin.rate_limited", severity: "critical", request, actorIdentifier: "network", httpStatus: 429, dedupeWindowMs: WINDOW_MS, details: { deduplicatedWindowMs: WINDOW_MS } });
    return NextResponse.json({ error: "Too many sign-in requests from this network. Please wait 15 minutes before trying again." }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "900" }
    });
  }

  const accounts = db.collection<SuperAdminAccountRecord>("super_admin_accounts");
  const account = await accounts.findOne({ _id: "primary", email, status: "active" });
  const accountLockoutKey = createHash("sha256")
    .update(account ? "super-admin-account:primary" : "super-admin-unknown-email:" + email)
    .digest("hex");
  const existingLockout = await getAccountLockout(db, accountLockoutKey, now);
  if (existingLockout.locked) {
    await recordSecurityEvent(db, { type: "super_admin.account_locked", severity: "critical", request, actorIdentifier: email, httpStatus: 423, dedupeWindowMs: WINDOW_MS });
    return NextResponse.json({ error: "Too many failed sign-in attempts. Super Admin sign-in is temporarily locked." }, {
      status: 423, headers: { "Cache-Control": "no-store", "Retry-After": String(existingLockout.retryAfterSeconds) }
    });
  }
  const passwordValid = account && typeof account.passwordHash === "string"
    ? await verifyPassword(password, account.passwordHash)
    : await verifyPassword(password, "scrypt:" + "0".repeat(32) + ":" + "0".repeat(128));
  if (!account || !passwordValid) {
    await recordSecurityEvent(db, { type: "super_admin.login_failed", severity: "critical", request, actorIdentifier: email, httpStatus: 401 });
    await recordAccountAuthFailure(db, accountLockoutKey, now);
    const lockout = await getAccountLockout(db, accountLockoutKey, now);
    const emailAllowed = await consumeAuthRateLimit(db, emailKey, 8, WINDOW_MS, now);
    if (lockout.locked) return NextResponse.json({ error: "Too many failed sign-in attempts. Super Admin sign-in is temporarily locked." }, {
      status: 423, headers: { "Cache-Control": "no-store", "Retry-After": String(lockout.retryAfterSeconds) }
    });
    if (!emailAllowed) return NextResponse.json({ error: "Too many failed sign-in attempts. Please wait 15 minutes before trying again." }, {
      status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" }
    });
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  await db.collection("auth_rate_limits").deleteOne({ key: emailKey });

  if (account.mfaEnabled === true) {
    if (!mfaCode) {
      return NextResponse.json({ mfaRequired: true }, { headers: { "Cache-Control": "no-store" } });
    }

    let verified = false;
    if (/^\d{6}$/.test(mfaCode)) {
      try {
        if (typeof account.mfaSecretEncrypted !== "string") throw new Error("MFA secret is missing.");
        const counter = matchingSuperAdminTotpCounter(decryptSuperAdminMfaSecret(account.mfaSecretEncrypted), mfaCode);
        if (counter !== null) {
          // Atomically consume the TOTP counter: concurrent requests or replayed
          // codes from the same 30-second step cannot create another session.
          const consumedCounter = await accounts.updateOne(
            {
              _id: "primary",
              status: "active",
              mfaEnabled: true,
              $or: [
                { mfaLastUsedCounter: { $exists: false } },
                { mfaLastUsedCounter: { $lt: counter } }
              ]
            },
            { $set: { mfaLastUsedCounter: counter, mfaLastUsedAt: new Date() } }
          );
          verified = consumedCounter.modifiedCount === 1;
        }
      } catch {
        return NextResponse.json({ error: "Super Admin MFA is temporarily unavailable. Contact the platform owner." }, {
          status: 503,
          headers: { "Cache-Control": "no-store" }
        });
      }
    } else {
      const normalizedRecoveryCode = mfaCode.replace(/[\s-]/g, "").toUpperCase();
      if (/^[A-F0-9]{24}$/.test(normalizedRecoveryCode)) {
        const recoveryHash = hashSuperAdminRecoveryCode(normalizedRecoveryCode);
        const consumed = await accounts.updateOne(
          { _id: "primary", status: "active", mfaRecoveryCodeHashes: recoveryHash },
          { $pull: { mfaRecoveryCodeHashes: recoveryHash } }
        );
        verified = consumed.modifiedCount === 1;
      }
    }

    if (!verified) {
      await recordSecurityEvent(db, { type: "super_admin.mfa_failed", severity: "critical", request, actorIdentifier: email, httpStatus: 401 });
      await recordAccountAuthFailure(db, accountLockoutKey, new Date());
      const accountLockout = await getAccountLockout(db, accountLockoutKey, new Date());
      const mfaFailureKey = createHash("sha256").update("super-admin-mfa-failures:" + email + ":ip:" + ip).digest("hex");
      const mfaAllowed = await consumeAuthRateLimit(db, mfaFailureKey, 8, WINDOW_MS, new Date());
      if (accountLockout.locked) return NextResponse.json({ error: "Too many failed attempts. Super Admin sign-in is temporarily locked." }, {
        status: 423, headers: { "Cache-Control": "no-store", "Retry-After": String(accountLockout.retryAfterSeconds) }
      });
      if (!mfaAllowed) return NextResponse.json({ error: "Too many failed MFA attempts. Please wait 15 minutes before trying again." }, {
        status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" }
      });
      return NextResponse.json({ error: "The authenticator code or recovery code is invalid." }, {
        status: 401,
        headers: { "Cache-Control": "no-store" }
      });
    }
    await db.collection("auth_rate_limits").deleteOne({
      key: createHash("sha256").update("super-admin-mfa-failures:" + email + ":ip:" + ip).digest("hex")
    });

    await clearAccountAuthFailures(db, accountLockoutKey);
    // Revoke the ordinary marketplace session only after password and MFA succeed.
    await destroySession();
    await createSuperAdminSession("primary");
    await recordSecurityEvent(db, { type: "super_admin.login_success", severity: "info", request, actorIdentifier: email, httpStatus: 200 });
    return NextResponse.json({
      authenticated: true,
      superAdmin: {
        firstName: String(account.firstName || ""),
        surname: String(account.surname || ""),
        email: String(account.email || "")
      }
    }, { headers: { "Cache-Control": "no-store" } });
  }

  await clearAccountAuthFailures(db, accountLockoutKey);
  try {
    assertSuperAdminMfaEncryptionConfigured();
    await createSuperAdminMfaSetupSession();
  } catch {
    return NextResponse.json({ error: "Super Admin MFA is not configured securely on the server. Contact the platform owner." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    });
  }

  return NextResponse.json({ mfaSetupRequired: true }, { headers: { "Cache-Control": "no-store" } });
}
