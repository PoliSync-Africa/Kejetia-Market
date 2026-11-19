import { createHmac } from "node:crypto";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

export async function sendBrevoEmail(input: { to: string; subject: string; htmlContent: string; textContent: string }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || "no-reply@kejetiaonlinemall.com";
  const senderName = process.env.BREVO_SENDER_NAME || "Kejetia Online Mall";
  if (!apiKey) throw new Error("Email delivery is not configured.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) throw new Error("The email sender address is invalid.");

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: { "accept": "application/json", "api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: input.to }],
      subject: input.subject,
      htmlContent: input.htmlContent,
      textContent: input.textContent
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    // Avoid logging provider response bodies because they may contain account or delivery details.
    throw new Error("Email delivery failed. Check the Brevo API key, sender verification and account permissions.");
  }
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character] || character);
}

export function hashEmailVerificationCode(code: string) {
  const key = process.env.EMAIL_VERIFICATION_CODE_PEPPER || process.env.AUTH_SECRET;
  if (!key || key.length < 32) throw new Error("A verification-code secret of at least 32 characters is required.");
  return createHmac("sha256", key).update(code).digest("hex");
}
