import { cookies } from "next/headers";
import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getDatabase } from "@/lib/mongodb";
import { normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";
import type { ObjectId } from "mongodb";

const scrypt = promisify(nodeScrypt);
const SESSION_COOKIE = "kejetia_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const SESSION_ACTIVITY_WRITE_INTERVAL_MS = 5 * 60 * 1000;

export type UserRole = "buyer" | "seller" | "staff";
export const STAFF_PERMISSIONS = ["advertising:review"] as const;
export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];

export function hasPermission(user: { role: UserRole; staffPermissions?: StaffPermission[] } | null, permission: StaffPermission) {
  if (!user) return false;
  return user.role === "staff" && Array.isArray(user.staffPermissions) && user.staffPermissions.includes(permission);
}

export type AuthUser = {
  _id: ObjectId;
  firstName: string;
  surname: string;
  email?: string;
  phone?: string;
  role: UserRole;
  staffPermissions?: StaffPermission[];
  sellerStatus?: "not_seller" | "not_applied" | "pending" | "approved" | "suspended";
  businessType?: "retail" | "wholesale" | "suppliers" | "manufacturers" | null;
  verified: boolean;
  profilePhotoUrl?: string | null;
  settings?: { language?: "en" | "tw" | "fr" };
};

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizePhone(value: unknown) {
  return normalizeGhanaMobilePhone(value) || "";
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  // Treat malformed or legacy database values as failed authentication, not
  // as an exception that can turn a login attempt into a server error.
  if (
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 128 ||
    typeof encoded !== "string"
  ) return false;

  const parts = encoded.split(":");
  if (parts.length !== 3) return false;
  const [scheme, salt, digest] = parts;
  if (
    scheme !== "scrypt" ||
    !salt || !/^[a-f0-9]{32}$/i.test(salt) ||
    !digest || !/^[a-f0-9]{128}$/i.test(digest)
  ) return false;

  try {
    const derived = (await scrypt(password, salt, 64)) as Buffer;
    const expected = Buffer.from(digest, "hex");
    return expected.length === derived.length && timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: ObjectId, options: { mfaVerified?: boolean } = {}) {
  const db = await getDatabase();
  const account = await db.collection("users").findOne(
    { _id: userId },
    { projection: { accountMfaEnabledAt: 1 } }
  );
  const mfaEnabled = Boolean(account?.accountMfaEnabledAt);
  if (mfaEnabled && options.mfaVerified !== true) {
    throw new Error("Account authenticator verification is required before issuing a session.");
  }
  if (!mfaEnabled && options.mfaVerified === true) {
    throw new Error("This account no longer requires an authenticator challenge. Sign in again.");
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  await db.collection("sessions").insertOne({
    tokenHash,
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    ...(mfaEnabled ? { mfaVerifiedAt: now } : {})
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000
  });
}
export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token && process.env.MONGODB_URI) {
    try {
      const db = await getDatabase();
      await db.collection("sessions").deleteOne({ tokenHash: hashSessionToken(token) });
    } catch {
      // Session cookie is still cleared even if the backing store is unavailable.
    }
  }
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!process.env.MONGODB_URI) return null;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = await getDatabase();
  const session = await db.collection("sessions").findOne({
    tokenHash: hashSessionToken(token),
    expiresAt: { $gt: new Date() }
  });

  if (!session) return null;

  let user = await db.collection("users").findOne({ _id: session.userId });
  // Re-check governance on every request, not only at login. This prevents stale
  // sessions and inconsistent legacy flags from bypassing suspension/deletion.
  if (
    !user ||
    user.disabledAt ||
    user.suspendedAt ||
    user.accountGovernance?.status === "suspended" ||
    (user.deletionRequestedAt && user.scheduledDeletionAt)
  ) return null;

  // A session issued before MFA enrollment must never remain valid after MFA is enabled.
  if (user.accountMfaEnabledAt && !session.mfaVerifiedAt) return null;

  // Privileged identities must never be interpreted as ordinary marketplace
  // users. Super Admin uses the separate super_admin_accounts/session system;
  // legacy admin records require explicit Super Admin-led migration to staff.
  // Fail closed rather than coercing an unknown/privileged role into buyer.
  if (user.role === "admin" || user.role === "super_admin") return null;
  if (!["buyer", "seller", "staff"].includes(user.role)) return null;

  // Do not let sessions created by the former advertiser-signup bypass remain
  // authenticated. These legacy records predate emailVerificationRequired.
  const legacyUnverifiedAdvertiser =
    user.advertiserAccount === true &&
    typeof user.email === "string" &&
    user.verified !== true &&
    !user.emailVerifiedAt;
  if ((user.emailVerificationRequired === true && !user.emailVerifiedAt) || legacyUnverifiedAdvertiser) return null;

  // Older signup builds recorded seller intent in legalAcceptance but incorrectly
  // persisted the account as a buyer. Recover only that explicit seller selection.
  if (user.role === "buyer" && user.legalAcceptance?.accountType === "seller") {
    await db.collection("users").updateOne(
      { _id: user._id, role: "buyer", "legalAcceptance.accountType": "seller" },
      { $set: { role: "seller", sellerStatus: "not_applied", updatedAt: new Date() } }
    );
    const migratedUser = await db.collection("users").findOne({ _id: user._id });
    if (migratedUser) user = migratedUser;
  }

  // Avoid a write on every authenticated request. Under high concurrency,
  // refreshing lastSeenAt on every page/API request creates substantial write
  // amplification. The bounded five-minute activity window still supports
  // operational visibility without turning reads into constant session writes.
  const activityNow = new Date();
  const activityCutoff = new Date(activityNow.getTime() - SESSION_ACTIVITY_WRITE_INTERVAL_MS);
  const lastSeenAtMs = session.lastSeenAt instanceof Date ? session.lastSeenAt.getTime() : 0;
  if (lastSeenAtMs <= activityCutoff.getTime()) {
    await db.collection("sessions").updateOne(
      {
        _id: session._id,
        $or: [
          { lastSeenAt: { $lt: activityCutoff } },
          { lastSeenAt: { $exists: false } },
          { lastSeenAt: null }
        ]
      },
      { $set: { lastSeenAt: activityNow } }
    );
  }

  return {
    _id: user._id,
    firstName: user.firstName,
    surname: user.surname,
    email: user.email,
    phone: user.phone,
    role: user.role as UserRole,
    staffPermissions: Array.isArray(user.staffPermissions) ? user.staffPermissions.filter((permission: unknown): permission is StaffPermission => STAFF_PERMISSIONS.includes(permission as StaffPermission)) : [],
    sellerStatus: user.role === "seller" ? (user.sellerStatus && user.sellerStatus !== "not_seller" ? user.sellerStatus : "not_applied") : "not_seller",
    businessType: ["retail", "wholesale", "suppliers", "manufacturers"].includes(user.businessType) ? user.businessType : null,
    verified: Boolean(user.verified),
    profilePhotoUrl: typeof user.profilePhotoUrl === "string" ? user.profilePhotoUrl : null,
    settings: {
      language: ["en", "tw", "fr"].includes(user.settings?.language) ? user.settings.language as "en" | "tw" | "fr" : undefined
    }
  };
}

export function cleanEmail(value: unknown) {
  return normalizeEmail(value);
}

export function cleanPhone(value: unknown) {
  return normalizePhone(value);
}
