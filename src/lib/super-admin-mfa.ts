import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual
} from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_STEP_SECONDS = 30;
const TOTP_WINDOW_STEPS = 1;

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
    if (index < 0) throw new Error("Invalid MFA secret.");
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function encryptionKey() {
  const configured = process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY || "";
  const key = Buffer.from(configured.trim(), "base64");
  if (key.length !== 32) {
    throw new Error("SUPER_ADMIN_MFA_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
}

export function assertSuperAdminMfaEncryptionConfigured() {
  encryptionKey();
}

export function generateSuperAdminMfaSecret() {
  return encodeBase32(randomBytes(20));
}

const SUPER_ADMIN_MFA_AAD_V2 = Buffer.from("kejetia-market:super-admin:primary:mfa:v2", "utf8");

export function encryptSuperAdminMfaSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  // Bind ciphertext to this privileged account and schema version. A ciphertext
  // copied from another context cannot be silently accepted as this account's MFA secret.
  cipher.setAAD(SUPER_ADMIN_MFA_AAD_V2);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v2", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptSuperAdminMfaSecret(value: string) {
  const [version, ivValue, tagValue, encryptedValue] = value.split(".");
  if ((version !== "v1" && version !== "v2") || !ivValue || !tagValue || !encryptedValue) {
    throw new Error("Invalid encrypted Super Admin MFA secret.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
  if (version === "v2") decipher.setAAD(SUPER_ADMIN_MFA_AAD_V2);
  // Continue to read legacy v1 records so this hardening change does not lock
  // out an enrolled administrator; newly encrypted secrets use authenticated v2.
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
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

export function matchingSuperAdminTotpCounter(secret: string, suppliedCode: string, now = Date.now()): number | null {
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

export function verifySuperAdminTotp(secret: string, suppliedCode: string, now = Date.now()) {
  return matchingSuperAdminTotpCounter(secret, suppliedCode, now) !== null;
}

export function createSuperAdminOtpAuthUri(secret: string, email: string) {
  const label = encodeURIComponent("Kejetia Online Mall:" + email);
  const issuer = encodeURIComponent("Kejetia Online Mall");
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=${TOTP_STEP_SECONDS}`;
}

export function generateSuperAdminRecoveryCodes() {
  return Array.from({ length: 10 }, () => randomBytes(12).toString("hex").toUpperCase());
}

export function hashSuperAdminRecoveryCode(code: string) {
  return createHash("sha256").update(code.replace(/[\s-]/g, "").toUpperCase()).digest("hex");
}
