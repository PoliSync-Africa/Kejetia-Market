import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentUser, verifyPassword } from "@/lib/auth";
import { hashSuperAdminRecoveryCode, matchingSuperAdminTotpCounter } from "@/lib/super-admin-mfa";
import { decryptSuperAdminMfaSecret, encryptSuperAdminMfaSecret, generateSuperAdminMfaSecret } from "@/lib/super-admin-mfa";

const SUPER_ADMIN_SESSION_COOKIE = "kejetia_super_admin_session";
// Keep the absolute lifetime short; the independent 30-minute idle timeout remains enforced.
const SUPER_ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 8;
const SUPER_ADMIN_IDLE_TIMEOUT_MS = 1000 * 60 * 30;
const SUPER_ADMIN_MFA_SETUP_COOKIE = "kejetia_super_admin_mfa_setup";
const SUPER_ADMIN_MFA_SETUP_TTL_MS = 10 * 60 * 1000;
let sessionIndexesPromise: Promise<void> | null = null;
let mfaSetupIndexesPromise: Promise<void> | null = null;

type SuperAdminAccountRecord = {
  _id: "primary";
  mfaEnabled?: boolean;
  firstName?: string;
  surname?: string;
  email?: string;
  status: string;
};

export type SuperAdminAuthUser = {
  _id: "primary";
  firstName: string;
  surname: string;
  email: string;
};

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function ensureSuperAdminSessionIndexes() {
  if (!sessionIndexesPromise) {
    const db = await getDatabase();
    sessionIndexesPromise = Promise.all([
      db.collection("super_admin_sessions").createIndex(
        { tokenHash: 1 },
        { unique: true, name: "uniq_super_admin_session_token_hash" }
      ),
      db.collection("super_admin_sessions").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ttl_super_admin_sessions" }
      )
    ]).then(() => undefined).catch(error => {
      sessionIndexesPromise = null;
      throw error;
    });
  }
  await sessionIndexesPromise;
}

async function ensureSuperAdminMfaSetupIndexes() {
  if (!mfaSetupIndexesPromise) {
    const db = await getDatabase();
    mfaSetupIndexesPromise = Promise.all([
      db.collection("super_admin_mfa_setup_sessions").createIndex(
        { tokenHash: 1 },
        { unique: true, name: "uniq_super_admin_mfa_setup_token_hash" }
      ),
      db.collection("super_admin_mfa_setup_sessions").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ttl_super_admin_mfa_setup_sessions" }
      )
    ]).then(() => undefined).catch(error => {
      mfaSetupIndexesPromise = null;
      throw error;
    });
  }
  await mfaSetupIndexesPromise;
}

export async function createSuperAdminMfaSetupSession() {
  await ensureSuperAdminMfaSetupIndexes();
  const token = randomBytes(32).toString("base64url");
  const secret = generateSuperAdminMfaSecret();
  const db = await getDatabase();
  await db.collection("super_admin_mfa_setup_sessions").deleteMany({ accountId: "primary" });
  await db.collection("super_admin_mfa_setup_sessions").insertOne({
    tokenHash: hashSessionToken(token),
    accountId: "primary",
    secretEncrypted: encryptSuperAdminMfaSecret(secret),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + SUPER_ADMIN_MFA_SETUP_TTL_MS)
  });

  const store = await cookies();
  store.set(SUPER_ADMIN_MFA_SETUP_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/super-admin/auth/mfa",
    maxAge: SUPER_ADMIN_MFA_SETUP_TTL_MS / 1000
  });
}

export async function getCurrentSuperAdminMfaSetup() {
  if (!process.env.MONGODB_URI) return null;
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_MFA_SETUP_COOKIE)?.value;
  if (!token) return null;

  await ensureSuperAdminMfaSetupIndexes();
  const db = await getDatabase();
  const setup = await db.collection("super_admin_mfa_setup_sessions").findOne({
    tokenHash: hashSessionToken(token),
    accountId: "primary",
    expiresAt: { $gt: new Date() }
  });
  if (!setup || typeof setup.secretEncrypted !== "string") return null;
  return {
    tokenHash: hashSessionToken(token),
    secret: decryptSuperAdminMfaSecret(setup.secretEncrypted)
  };
}

export async function destroySuperAdminMfaSetupSession() {
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_MFA_SETUP_COOKIE)?.value;
  if (token && process.env.MONGODB_URI) {
    try {
      const db = await getDatabase();
      await db.collection("super_admin_mfa_setup_sessions").deleteOne({
        tokenHash: hashSessionToken(token)
      });
    } catch {
      // Always clear the setup cookie even if the backing store is unavailable.
    }
  }
  store.set(SUPER_ADMIN_MFA_SETUP_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/super-admin/auth/mfa",
    maxAge: 0
  });
}

export async function createSuperAdminSession(accountId: "primary" = "primary") {
  await ensureSuperAdminSessionIndexes();
  const token = randomBytes(32).toString("base64url");
  const db = await getDatabase();
  const account = await db.collection<SuperAdminAccountRecord>("super_admin_accounts").findOne({
    _id: accountId,
    status: "active",
    mfaEnabled: true
  });
  if (!account) throw new Error("A fully enrolled Super Admin account is required before creating a session.");
  await db.collection("super_admin_sessions").insertOne({
    tokenHash: hashSessionToken(token),
    accountId,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + SUPER_ADMIN_SESSION_TTL_MS),
    mfaVerifiedAt: new Date()
  });

  const store = await cookies();
  store.set(SUPER_ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SUPER_ADMIN_SESSION_TTL_MS / 1000
  });
}

export async function destroySuperAdminSession() {
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_SESSION_COOKIE)?.value;
  if (token && process.env.MONGODB_URI) {
    try {
      const db = await getDatabase();
      await db.collection("super_admin_sessions").deleteOne({ tokenHash: hashSessionToken(token) });
    } catch {
      // Always clear the browser cookie even if the session store is unavailable.
    }
  }
  store.delete(SUPER_ADMIN_SESSION_COOKIE);
  await destroySuperAdminMfaSetupSession();
}

export async function getCurrentSuperAdmin(options: { requireRecentMfa?: boolean } = {}): Promise<SuperAdminAuthUser | null> {
  if (!process.env.MONGODB_URI) return null;
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  // Resolve legacy dual-cookie states conservatively: a valid standard account
  // takes precedence, and the privileged session is revoked rather than inherited.
  if (await getCurrentUser()) {
    await destroySuperAdminSession();
    return null;
  }

  await ensureSuperAdminSessionIndexes();
  const db = await getDatabase();
  const now = new Date();
  const idleCutoff = new Date(now.getTime() - SUPER_ADMIN_IDLE_TIMEOUT_MS);
  const tokenHash = hashSessionToken(token);
  const session = await db.collection("super_admin_sessions").findOne({
    tokenHash,
    accountId: "primary",
    expiresAt: { $gt: now },
    ...(options.requireRecentMfa ? { mfaVerifiedAt: { $gt: new Date(now.getTime() - 10 * 60 * 1000) } } : {}),
    $or: [
      { lastSeenAt: { $gt: idleCutoff } },
      { lastSeenAt: { $exists: false }, createdAt: { $gt: idleCutoff } }
    ]
  });
  if (!session) return null;

  const account = await db.collection<SuperAdminAccountRecord>("super_admin_accounts").findOne({
    _id: "primary",
    status: "active"
  });
  if (!account || account.mfaEnabled !== true) return null;

  await db.collection("super_admin_sessions").updateOne(
    { _id: session._id, expiresAt: { $gt: now } },
    { $set: { lastSeenAt: now } }
  );

  return {
    _id: "primary",
    firstName: String(account.firstName || ""),
    surname: String(account.surname || ""),
    email: String(account.email || "")
  };
}


/**
 * Require the current privileged session, current password, and a fresh
 * single-use TOTP or recovery code before allowing sensitive control actions.
 */
export async function verifySuperAdminStepUp(password: string, suppliedCode: string): Promise<boolean> {
  if (!process.env.MONGODB_URI || !password || password.length > 128 || suppliedCode.length > 64) return false;
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_SESSION_COOKIE)?.value;
  if (!token) return false;
  await ensureSuperAdminSessionIndexes();
  const db = await getDatabase();
  const now = new Date();
  const session = await db.collection("super_admin_sessions").findOne({
    tokenHash: hashSessionToken(token),
    accountId: "primary",
    expiresAt: { $gt: now },
    $or: [
      { lastSeenAt: { $gt: new Date(now.getTime() - SUPER_ADMIN_IDLE_TIMEOUT_MS) } },
      { lastSeenAt: { $exists: false }, createdAt: { $gt: new Date(now.getTime() - SUPER_ADMIN_IDLE_TIMEOUT_MS) } }
    ]
  });
  if (!session) return false;
  const accounts = db.collection<SuperAdminAccountRecord & { passwordHash?: string; mfaSecretEncrypted?: string; mfaRecoveryCodeHashes?: string[]; mfaLastUsedCounter?: number }>("super_admin_accounts");
  const account = await accounts.findOne({ _id: "primary", status: "active", mfaEnabled: true });
  if (!account || typeof account.passwordHash !== "string" || !(await verifyPassword(password, account.passwordHash))) return false;

  let verified = false;
  if (/^\d{6}$/.test(suppliedCode)) {
    if (!account.mfaSecretEncrypted) return false;
    const counter = matchingSuperAdminTotpCounter(decryptSuperAdminMfaSecret(account.mfaSecretEncrypted), suppliedCode);
    if (counter !== null) {
      const consumed = await accounts.updateOne({
        _id: "primary",
        status: "active",
        mfaEnabled: true,
        $or: [
          { mfaLastUsedCounter: { $exists: false } },
          { mfaLastUsedCounter: { $lt: counter } }
        ]
      }, { $set: { mfaLastUsedCounter: counter, mfaLastUsedAt: now } });
      verified = consumed.modifiedCount === 1;
    }
  } else {
    const normalized = suppliedCode.replace(/[\s-]/g, "").toUpperCase();
    if (/^[A-F0-9]{24}$/.test(normalized)) {
      const recoveryHash = hashSuperAdminRecoveryCode(normalized);
      const consumed = await accounts.updateOne(
        { _id: "primary", status: "active", mfaRecoveryCodeHashes: recoveryHash },
        { $pull: { mfaRecoveryCodeHashes: recoveryHash } }
      );
      verified = consumed.modifiedCount === 1;
    }
  }
  if (!verified) return false;
  const sessionUpdate = await db.collection("super_admin_sessions").updateOne(
    { _id: session._id, expiresAt: { $gt: now } },
    { $set: { mfaVerifiedAt: now, lastSeenAt: now } }
  );
  // Do not report success unless the current session actually received the
  // recent-MFA timestamp checked by protected pages and APIs.
  return sessionUpdate.matchedCount === 1;
}
