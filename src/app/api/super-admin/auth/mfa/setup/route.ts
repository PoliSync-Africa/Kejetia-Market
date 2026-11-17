import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import {
  createSuperAdminSession,
  destroySuperAdminMfaSetupSession,
  getCurrentSuperAdminMfaSetup
} from "@/lib/super-admin-auth";
import {
  assertSuperAdminMfaEncryptionConfigured,
  createSuperAdminOtpAuthUri,
  encryptSuperAdminMfaSecret,
  generateSuperAdminRecoveryCodes,
  hashSuperAdminRecoveryCode,
  matchingSuperAdminTotpCounter
} from "@/lib/super-admin-mfa";

export const dynamic = "force-dynamic";

type SuperAdminAccountRecord = {
  _id: "primary";
  email: string;
  status: string;
  mfaEnabled?: boolean;
};

export async function GET() {
  const setup = await getCurrentSuperAdminMfaSetup();
  if (!setup) {
    return NextResponse.json({ error: "Your MFA setup session has expired. Sign in again." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const db = await getDatabase();
  const account = await db.collection<SuperAdminAccountRecord>("super_admin_accounts").findOne({
    _id: "primary",
    status: "active"
  });
  if (!account || account.mfaEnabled === true) {
    await destroySuperAdminMfaSetupSession();
    return NextResponse.json({ error: "MFA setup is no longer available for this account." }, {
      status: 409,
      headers: { "Cache-Control": "no-store" }
    });
  }

  return NextResponse.json({
    secret: setup.secret,
    otpauthUri: createSuperAdminOtpAuthUri(setup.secret, account.email)
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const setup = await getCurrentSuperAdminMfaSetup();
  if (!setup) {
    return NextResponse.json({ error: "Your MFA setup session has expired. Sign in again." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const setupKey = createHash("sha256").update("super-admin-mfa-setup:" + setup.tokenHash).digest("hex");
  const db = await getDatabase();
  if (!(await consumeAuthRateLimit(db, setupKey, 10, 15 * 60 * 1000))) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "900" }
    });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const setupCounter = matchingSuperAdminTotpCounter(setup.secret, code);
  if (setupCounter === null) {
    return NextResponse.json({ error: "That authenticator code is invalid. Check the code and try again." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" }
    });
  }

  try {
    assertSuperAdminMfaEncryptionConfigured();
  } catch {
    return NextResponse.json({ error: "MFA encryption is not configured securely on the server." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const accounts = db.collection<SuperAdminAccountRecord & {
    mfaSecretEncrypted?: string;
    mfaRecoveryCodeHashes?: string[];
    mfaEnabledAt?: Date;
  }>("super_admin_accounts");
  const recoveryCodes = generateSuperAdminRecoveryCodes();
  const client = await getMongoClient();
  const session = client.startSession();
  let enabled = false;
  try {
    await session.withTransaction(async () => {
      enabled = false;
      const result = await accounts.updateOne(
        { _id: "primary", status: "active", mfaEnabled: { $ne: true } },
        {
          $set: {
            mfaEnabled: true,
            mfaSecretEncrypted: encryptSuperAdminMfaSecret(setup.secret),
            mfaRecoveryCodeHashes: recoveryCodes.map(hashSuperAdminRecoveryCode),
            mfaEnabledAt: new Date(),
            mfaLastUsedCounter: setupCounter,
            mfaLastUsedAt: new Date()
          }
        },
        { session }
      );
      if (result.modifiedCount !== 1) return;

      // Revoke sessions that may have been issued before MFA became mandatory.
      await db.collection("super_admin_sessions").deleteMany({ accountId: "primary" }, { session });

      await db.collection("admin_audit_log").insertOne({
        actorId: "primary",
        actorType: "super_admin",
        action: "super_admin_mfa_enabled",
        targetType: "super_admin_account",
        createdAt: new Date(),
        recoveryCodeCount: recoveryCodes.length
      }, { session });
      enabled = true;
    });
  } catch {
    return NextResponse.json({ error: "Unable to finish MFA setup safely. Your setup session is still available; please try again." }, {
      status: 500,
      headers: { "Cache-Control": "no-store" }
    });
  } finally {
    await session.endSession();
  }
  if (!enabled) {
    await destroySuperAdminMfaSetupSession();
    return NextResponse.json({ error: "MFA was already enabled or the Super Admin account is unavailable. Sign in again." }, {
      status: 409,
      headers: { "Cache-Control": "no-store" }
    });
  }

  // MFA enrollment has succeeded; remove any normal marketplace session before
  // issuing the fully enrolled Super Admin session for this browser.
  await destroySession();
  await destroySuperAdminMfaSetupSession();
  await createSuperAdminSession("primary");
  return NextResponse.json({
    enabled: true,
    recoveryCodes
  }, { headers: { "Cache-Control": "no-store" } });
}
