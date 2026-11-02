import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { getDatabase } from "@/lib/mongodb";

const SUPER_ADMIN_SESSION_COOKIE = "kejetia_super_admin_session";
const SUPER_ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 12;
let sessionIndexesPromise: Promise<void> | null = null;

type SuperAdminAccountRecord = {
  _id: "primary";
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

export async function createSuperAdminSession(accountId: "primary" = "primary") {
  await ensureSuperAdminSessionIndexes();
  const token = randomBytes(32).toString("base64url");
  const db = await getDatabase();
  await db.collection("super_admin_sessions").insertOne({
    tokenHash: hashSessionToken(token),
    accountId,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + SUPER_ADMIN_SESSION_TTL_MS)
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
}

export async function getCurrentSuperAdmin(): Promise<SuperAdminAuthUser | null> {
  if (!process.env.MONGODB_URI) return null;
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  await ensureSuperAdminSessionIndexes();
  const db = await getDatabase();
  const session = await db.collection("super_admin_sessions").findOne({
    tokenHash: hashSessionToken(token),
    accountId: "primary",
    expiresAt: { $gt: new Date() }
  });
  if (!session) return null;

  const account = await db.collection<SuperAdminAccountRecord>("super_admin_accounts").findOne({
    _id: "primary",
    status: "active"
  });
  if (!account) return null;

  await db.collection("super_admin_sessions").updateOne(
    { _id: session._id },
    { $set: { lastSeenAt: new Date() } }
  );

  return {
    _id: "primary",
    firstName: String(account.firstName || ""),
    surname: String(account.surname || ""),
    email: String(account.email || "")
  };
}
