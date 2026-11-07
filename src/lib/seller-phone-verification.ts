import { createHmac } from "node:crypto";
import type { ObjectId } from "mongodb";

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

function normalizeDigits(value: string) {
  return value.trim().replace(/[\s().-]/g, "");
}

/**
 * Accept Ghana mobile numbers entered as 024..., 23324..., or +23324...
 * and return one canonical E.164 value for verification and account storage.
 */
export function normalizeGhanaMobilePhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = normalizeDigits(value);
  const e164 = raw.startsWith("+")
    ? raw
    : raw.startsWith("0")
      ? "+233" + raw.slice(1)
      : raw.startsWith("233")
        ? "+" + raw
        : /^[25]\d{8}$/.test(raw)
          ? "+233" + raw
          : "";
  return /^\+233[25]\d{8}$/.test(e164) ? e164 : null;
}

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

export async function sendSellerPhoneVerificationSms(phone: string, code: string): Promise<SmsSendResult> {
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
        message: "Your Kejetia Market verification code is " + code + ". It expires in 10 minutes. Never share this code with anyone.",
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
