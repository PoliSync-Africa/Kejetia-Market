import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function getKey(): Buffer {
  const encoded = process.env.SELLER_IDENTITY_ENCRYPTION_KEY;
  if (!encoded) {
    throw new Error("Seller identity encryption key is not configured.");
  }

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new Error("Seller identity encryption key must be a valid base64-encoded 32-byte key.");
  }

  return key;
}

export function encryptSellerIdentity(value: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();

  return `enc:v1:${Buffer.concat([iv, tag, encrypted]).toString("base64")}`;
}

export function decryptSellerIdentity(value: string): string {
  if (!value.startsWith("enc:v1:")) {
    throw new Error("Seller identity value is not an encrypted v1 value.");
  }

  const payload = Buffer.from(value.slice(7), "base64");
  if (
    payload.length < IV_LENGTH + TAG_LENGTH ||
    payload.toString("base64") !== value.slice(7)
  ) {
    throw new Error("Invalid encrypted seller identity payload.");
  }

  const iv = payload.subarray(0, IV_LENGTH);
  const tag = payload.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = payload.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, getKey(), iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]).toString("utf8");
}
