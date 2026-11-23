import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual
} from "node:crypto";
import type { Db, ObjectId } from "mongodb";
import type { NextResponse } from "next/server";

export const ACCOUNT_MFA_CHALLENGE_COOKIE = "kejetia_account_mfa_challenge";
export const ACCOUNT_MFA_CHALLENGE_TTL_SECONDS = 5 * 60;

export function isTrustedAccountMfaOrigin(request: Request): boolean {
  const rawOrigin = request.headers.get("origin");
  if (!rawOrigin) return false;
  let origin: string;
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.origin !== rawOrigin || !["https:", "http:"].includes(parsed.protocol)) return false;
    origin = parsed.origin;
  } catch {
    return false;
  }

  const allowedOrigins = new Set<string>([
    "https://kejetiaonlinemall.com",
    "https://www.kejetiaonlinemall.com"
  ]);
  for (const configured of [process.env.NEXT_PUBLIC_APP_URL, process.env.RENDER_EXTERNAL_URL]) {
    if (!configured) continue;
    try {
      const parsed = new URL(configured);
      if (["https:", "http:"].includes(parsed.protocol)) allowedOrigins.add(parsed.origin);
    } catch {
      // Ignore malformed optional URLs; production origin validation remains fail-closed.
    }
  }
  if (process.env.NODE_ENV !== "production") {
    try {
      allowedOrigins.add(new URL(request.url).origin);
    } catch {
      return false;
    }
  }
  return allowedOrigins.has(origin);
}

const TOTP_STEP_SECONDS = 30;
const TOTP_WINDOW_STEPS = 1;
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function encryptionKey() {
  // Account MFA uses a dedicated key, separate from privileged Super Admin MFA.
  const configured = process.env.ACCOUNT_MFA_ENCRYPTION_KEY || "";
  const key = Buffer.from(configured.trim(), "base64");
  if (key.length !== 32) {
    throw new Error("ACCOUNT_MFA_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
}

export function assertAccountMfaEncryptionConfigured() {
  encryptionKey();
}

function encodeBase32(bytes: Buffer) {
  let output = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return output;
}

function decodeBase32(value: string) {
  const normalized = value.toUpperCase().replace(/=+$/g, "").replace(/\s/g, "");
  let buffer = 0;
  let bits = 0;
  const output: number[] = [];
  for (const character of normalized) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index < 0) throw new Error("Invalid authenticator secret.");
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function generateAccountMfaSecret() {
  return encodeBase32(randomBytes(20));
}

function accountMfaAad(userId: string) {
  return Buffer.from("kejetia-market:account:" + userId + ":mfa:v1", "utf8");
}

export function encryptAccountMfaSecret(secret: string, userId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(accountMfaAad(userId));
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptAccountMfaSecret(value: string, userId: string) {
  const [version, ivValue, tagValue, encryptedValue, extra] = value.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue || extra !== undefined) {
    throw new Error("Invalid encrypted account authenticator secret.");
  }
  const iv = Buffer.from(ivValue, "base64url");
  const tag = Buffer.from(tagValue, "base64url");
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Invalid encrypted account authenticator secret.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAAD(accountMfaAad(userId));
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final()
  ]).toString("utf8");
}

function totpAtCounter(secret: string, counter: number) {
  const key = decodeBase32(secret);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function matchingAccountMfaTotpCounter(secret: string, suppliedCode: string, now = Date.now()): number | null {
  const code = suppliedCode.trim();
  if (!/^\d{6}$/.test(code)) return null;
  const currentCounter = Math.floor(now / 1000 / TOTP_STEP_SECONDS);
  const supplied = Buffer.from(code, "utf8");
  for (let drift = -TOTP_WINDOW_STEPS; drift <= TOTP_WINDOW_STEPS; drift += 1) {
    const counter = currentCounter + drift;
    if (counter < 0) continue;
    const expected = Buffer.from(totpAtCounter(secret, counter), "utf8");
    if (expected.length === supplied.length && timingSafeEqual(expected, supplied)) return counter;
  }
  return null;
}

export function createAccountMfaOtpAuthUri(secret: string, identifier: string) {
  const label = encodeURIComponent("Kejetia Online Mall:" + identifier);
  const issuer = encodeURIComponent("Kejetia Online Mall");
  return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + issuer + "&algorithm=SHA1&digits=6&period=" + TOTP_STEP_SECONDS;
}

export function generateAccountMfaRecoveryCodes() {
  return Array.from({ length: 10 }, () => randomBytes(12).toString("hex").toUpperCase());
}

export function normalizeAccountMfaRecoveryCode(code: string) {
  return code.replace(/[\s-]/g, "").toUpperCase();
}

export function hashAccountMfaRecoveryCode(code: string) {
  return createHash("sha256").update(normalizeAccountMfaRecoveryCode(code)).digest("hex");
}

export function hashAccountMfaChallengeToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

let challengeIndexesPromise: Promise<void> | null = null;

async function ensureChallengeIndexes(db: Db) {
  if (!challengeIndexesPromise) {
    challengeIndexesPromise = Promise.all([
      db.collection("account_mfa_login_challenges").createIndex(
        { tokenHash: 1 },
        { unique: true, name: "account_mfa_challenge_token_unique" }
      ),
      db.collection("account_mfa_login_challenges").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "account_mfa_challenge_expiry" }
      )
    ]).then(() => undefined).catch(error => {
      challengeIndexesPromise = null;
      throw error;
    });
  }
  await challengeIndexesPromise;
}

export async function createAccountMfaChallenge(
  db: Db,
  userId: ObjectId,
  authMethod: "password" | "google",
  now = new Date()
) {
  await ensureChallengeIndexes(db);
  const token = randomBytes(32).toString("base64url");
  await db.collection("account_mfa_login_challenges").insertOne({
    tokenHash: hashAccountMfaChallengeToken(token),
    userId,
    authMethod,
    attempts: 0,
    createdAt: now,
    expiresAt: new Date(now.getTime() + ACCOUNT_MFA_CHALLENGE_TTL_SECONDS * 1000)
  });
  return token;
}

export function setAccountMfaChallengeCookie(response: NextResponse, token: string) {
  response.cookies.set(ACCOUNT_MFA_CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/account/mfa",
    maxAge: ACCOUNT_MFA_CHALLENGE_TTL_SECONDS
  });
  return response;
}

export function clearAccountMfaChallengeCookie(response: NextResponse) {
  response.cookies.set(ACCOUNT_MFA_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/account/mfa",
    maxAge: 0
  });
  return response;
}

export type AccountMfaRecord = {
  _id: ObjectId;
  firstName?: string;
  surname?: string;
  phone?: string;
  role?: string;
  businessType?: string | null;
  profilePhotoUrl?: string | null;
  staffPermissions?: string[];
  sellerStatus?: string;
  advertiserAccount?: boolean;
  verified?: boolean;
  emailVerificationRequired?: boolean;
  emailVerifiedAt?: Date;
  disabledAt?: Date;
  disabledByAccountDeletion?: boolean;
  deactivatedAt?: Date;
  suspendedAt?: Date;
  deletionRequestedAt?: Date;
  scheduledDeletionAt?: Date;
  accountGovernance?: { status?: string };
  email?: string;
  accountMfaEnabledAt?: Date;
  accountMfaSecretEncrypted?: string;
  accountMfaRecoveryCodeHashes?: string[];
  accountMfaLastUsedCounter?: number;
};

/**
 * Verify a TOTP or atomically consume one recovery code. TOTP counters are
 * monotonic per account to prevent replay of a valid six-digit code.
 */
export async function verifyAndConsumeAccountMfaCode(
  db: Db,
  account: AccountMfaRecord,
  suppliedCode: string,
  now = new Date()
): Promise<boolean> {
  if (!account.accountMfaEnabledAt || typeof account.accountMfaSecretEncrypted !== "string") return false;
  const code = suppliedCode.trim();
  if (/^\d{6}$/.test(code)) {
    const secret = decryptAccountMfaSecret(account.accountMfaSecretEncrypted, account._id.toString());
    const counter = matchingAccountMfaTotpCounter(secret, code, now.getTime());
    if (counter === null) return false;
    const updated = await db.collection("users").updateOne(
      {
        _id: account._id,
        accountMfaEnabledAt: { $exists: true },
        accountMfaSecretEncrypted: account.accountMfaSecretEncrypted,
        $or: [
          { accountMfaLastUsedCounter: { $exists: false } },
          { accountMfaLastUsedCounter: { $lt: counter } }
        ]
      },
      { $set: { accountMfaLastUsedCounter: counter, accountMfaLastUsedAt: now } }
    );
    return updated.modifiedCount === 1;
  }

  const normalized = normalizeAccountMfaRecoveryCode(code);
  if (!/^[A-F0-9]{24}$/.test(normalized)) return false;
  const codeHash = hashAccountMfaRecoveryCode(normalized);
  const users = db.collection<Document & { accountMfaRecoveryCodeHashes: string[] }>("users");
  const updated = await users.updateOne(
    {
      _id: account._id,
      accountMfaEnabledAt: { $exists: true },
      accountMfaSecretEncrypted: account.accountMfaSecretEncrypted,
      accountMfaRecoveryCodeHashes: codeHash
    },
    { $pull: { accountMfaRecoveryCodeHashes: { $eq: codeHash } } }
  );
  return updated.modifiedCount === 1;
}
