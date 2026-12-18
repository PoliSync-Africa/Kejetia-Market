import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const KEY_ENV = "VENDOR_CARD_AUTH_ENCRYPTION_KEY";
const AAD_PREFIX = "kejetia-online-mall:vendor-card-authorization:v1:";

function encryptionKey() {
  const configured = process.env[KEY_ENV] || "";
  const key = Buffer.from(configured.trim(), "base64");
  if (key.length !== 32) {
    throw new Error(KEY_ENV + " must be a base64-encoded 32-byte key.");
  }
  return key;
}

function assertContext(userId) {
  if (typeof userId !== "string" || !/^[a-f0-9]{24}$/i.test(userId)) {
    throw new Error("A valid vendor account identifier is required.");
  }
}

function assertAuthorizationCode(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > 512 ||
      !/^[A-Za-z0-9._~-]+$/.test(value)) {
    throw new Error("Invalid reusable card authorization value.");
  }
}

/**
 * Encrypt a reusable provider authorization before it is persisted.
 * Ciphertext is bound to the owning vendor account using AES-256-GCM AAD.
 * Never store or log the raw authorization code.
 */
export function encryptVendorCardAuthorization(authorizationCode, userId) {
  assertContext(userId);
  assertAuthorizationCode(authorizationCode);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(AAD_PREFIX + userId.toLowerCase(), "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(authorizationCode, "utf8"),
    cipher.final()
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url")
  ].join(".");
}

/** Decrypt only for the same vendor context; reject malformed or altered ciphertext. */
export function decryptVendorCardAuthorization(encryptedValue, userId) {
  assertContext(userId);
  if (typeof encryptedValue !== "string") throw new Error("Invalid encrypted card authorization.");
  const [version, ivValue, tagValue, ciphertextValue, extra] = encryptedValue.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !ciphertextValue || extra !== undefined) {
    throw new Error("Invalid encrypted card authorization.");
  }
  const iv = Buffer.from(ivValue, "base64url");
  const tag = Buffer.from(tagValue, "base64url");
  const ciphertext = Buffer.from(ciphertextValue, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length < 8 || ciphertext.length > 512) {
    throw new Error("Invalid encrypted card authorization.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAAD(Buffer.from(AAD_PREFIX + userId.toLowerCase(), "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
