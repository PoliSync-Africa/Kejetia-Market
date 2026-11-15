import { createCipheriv, randomBytes } from "node:crypto";

type SellerPayoutDetails = {
  accountHolderName: string;
  accountNumber: string;
  bankName?: string;
};

export function getSellerPayoutEncryptionKey() {
  const encoded = process.env.SELLER_PAYOUT_ENCRYPTION_KEY;
  if (!encoded) return null;
  const key = Buffer.from(encoded, "base64");
  return key.length === 32 && key.toString("base64") === encoded ? key : null;
}

export function encryptSellerPayoutDetails(value: SellerPayoutDetails, userId: string) {
  const key = getSellerPayoutEncryptionKey();
  if (!key) throw new Error("Seller payout encryption is not configured.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}
