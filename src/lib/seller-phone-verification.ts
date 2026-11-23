import { createHmac } from "node:crypto";
import type { ObjectId } from "mongodb";
export { normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";

export type SellerPhoneVerificationChallenge = {
  _id: string;
  phone: string;
  email: string;
  userId?: ObjectId;
  codeHash?: string;
  attempts: number;
  createdAt: Date;
  expiresAt: Date;
  verifiedAt?: Date;
  verificationTokenHash?: string;
};

type SmsSendResult = { ok: true } | { ok: false; reason: "not_configured" | "provider_error" };


function getCodePepper() {
  const pepper = process.env.EMAIL_VERIFICATION_CODE_PEPPER || process.env.AUTH_SECRET;
  if (!pepper || pepper.length < 32) throw new Error("A strong verification-code pepper is required.");
  return pepper;
}

export function isSellerPhoneVerificationConfigured() {
  const pepper = process.env.EMAIL_VERIFICATION_CODE_PEPPER || process.env.AUTH_SECRET;
  return Boolean(process.env.ARKESEL_API_KEY && process.env.ARKESEL_SENDER_ID && pepper && pepper.length >= 32);
}

export function hashSellerPhoneCode(code: string) {
  return createHmac("sha256", getCodePepper())
    .update("kejetia:seller-phone-code:v1:" + code)
    .digest("hex");
}

export function hashSellerPhoneToken(token: string) {
  return createHmac("sha256", getCodePepper())
    .update("kejetia:seller-phone-token:v1:" + token)
    .digest("hex");
}

export async function sendSellerPhoneVerificationSms(phone: string, code: string, firstName = "", purpose: "vendor" | "customer" | "payout" = "vendor"): Promise<SmsSendResult> {
  const apiKey = process.env.ARKESEL_API_KEY;
  const sender = process.env.ARKESEL_SENDER_ID;
  if (!apiKey || !sender) return { ok: false, reason: "not_configured" };

  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender,
        message: "Hello " + (firstName.trim().split(/\s+/)[0] || "there") + ", your Kejetia Online Mall " + (purpose === "payout" ? "payout account verification" : purpose === "customer" ? "account verification" : "vendor registration") + " code is " + code + ". It expires in 10 minutes. For your security, never share this OTP with anyone, including our staff.",
        recipients: [phone],
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const data: unknown = await response.json().catch(() => null);
    const providerStatus = data && typeof data === "object" ? (data as { status?: unknown }).status : null;
    if (!response.ok || providerStatus !== "success") return { ok: false, reason: "provider_error" };
    return { ok: true };
  } catch {
    return { ok: false, reason: "provider_error" };
  }
}
