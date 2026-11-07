import { createHmac } from "node:crypto";
import type { ObjectId } from "mongodb";

export type SellerEmailVerificationChallenge = {
  _id: string;
  email: string;
  userId?: ObjectId;
  codeHash?: string;
  attempts: number;
  createdAt: Date;
  expiresAt: Date;
  verifiedAt?: Date;
  verificationTokenHash?: string;
};

function getVerificationPepper() {
  const pepper = process.env.EMAIL_VERIFICATION_CODE_PEPPER || process.env.AUTH_SECRET;
  if (!pepper || pepper.length < 32) throw new Error("A strong verification-code pepper is required.");
  return pepper;
}

export function isSellerEmailVerificationConfigured() {
  const pepper = process.env.EMAIL_VERIFICATION_CODE_PEPPER || process.env.AUTH_SECRET;
  return Boolean(process.env.BREVO_API_KEY && pepper && pepper.length >= 32);
}

export function hashSellerEmailCode(code: string) {
  return createHmac("sha256", getVerificationPepper())
    .update("kejetia:seller-email-code:v1:" + code)
    .digest("hex");
}

export function hashSellerEmailToken(token: string) {
  return createHmac("sha256", getVerificationPepper())
    .update("kejetia:seller-email-token:v1:" + token)
    .digest("hex");
}
