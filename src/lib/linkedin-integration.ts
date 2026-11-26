import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const TOKEN_AAD = Buffer.from("kejetia-market:linkedin-integration:v1", "utf8");

function getEncryptionKey(): Buffer {
  const encoded = process.env.LINKEDIN_TOKEN_ENCRYPTION_KEY;
  if (!encoded) throw new Error("LinkedIn token encryption is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new Error("LINKEDIN_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
}

export function encryptLinkedInAccessToken(token: string): string {
  if (!token || token.length > 16384) throw new Error("Invalid LinkedIn access token.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  cipher.setAAD(TOKEN_AAD);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptLinkedInAccessToken(value: string): string {
  const [version, ivText, tagText, ciphertextText, extra] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || !ciphertextText || extra !== undefined) {
    throw new Error("Invalid encrypted LinkedIn token format.");
  }
  const iv = Buffer.from(ivText, "base64url");
  const tag = Buffer.from(tagText, "base64url");
  const ciphertext = Buffer.from(ciphertextText, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0 || ciphertext.length > 16384) {
    throw new Error("Invalid encrypted LinkedIn token payload.");
  }
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAAD(TOKEN_AAD);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
