import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { escapeHtml, hashEmailVerificationCode, sendBrevoEmail } from "@/lib/brevo-email";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Verification email service is temporarily unavailable. Please retry shortly." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  // Enforce limits before account lookup to reduce email-bombing and avoid
  // leaking whether an address is registered or awaiting verification.
  const emailKey = createHash("sha256").update("verification-resend:email:" + email).digest("hex");
  const emailAllowed = await consumeAuthRateLimit(db, emailKey, 5, 60 * 60 * 1000, now);
  const ipKey = createHash("sha256").update("verification-resend:ip:" + (trustedIp || "development")).digest("hex");
  const ipAllowed = await consumeAuthRateLimit(db, ipKey, 20, 60 * 60 * 1000, now);
  if (!emailAllowed || !ipAllowed) {
    return NextResponse.json({ message: "If the account needs verification, a new code will be sent." }, { status: 202, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  }
  const user = await db.collection("users").findOne({
    email,
    $or: [
      { emailVerificationRequired: true },
      { advertiserAccount: true, verified: { $ne: true }, emailVerifiedAt: { $exists: false } }
    ]
  }, { projection: { _id: 1, firstName: 1, role: 1, advertiserAccount: 1 } });
  if (!user) return NextResponse.json({ message: "If the account needs verification, a new code will be sent." }, { headers: { "Cache-Control": "no-store" } });

  const prior = await db.collection("email_verification_codes").findOne({ email });
  if (prior?.lastSentAt && now.getTime() - new Date(prior.lastSentAt).getTime() < 60_000) {
    return NextResponse.json({ error: "Please wait one minute before requesting another code." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  if (prior?.windowStart && now.getTime() - new Date(prior.windowStart).getTime() < 60 * 60_000 && Number(prior.resendCount || 0) >= 3) {
    return NextResponse.json({ error: "You have requested too many codes. Try again in an hour." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.collection("email_verification_codes").updateOne(
    { email },
    { $set: { userId: user._id, codeHash: hashEmailVerificationCode(code), expiresAt: new Date(now.getTime() + 10 * 60_000), attempts: 0, lastSentAt: now, windowStart: prior?.windowStart && now.getTime() - new Date(prior.windowStart).getTime() < 60 * 60_000 ? prior.windowStart : now, resendCount: prior?.windowStart && now.getTime() - new Date(prior.windowStart).getTime() < 60 * 60_000 ? Number(prior.resendCount || 0) + 1 : 1 } },
    { upsert: true }
  );
  try {
    const accountType = user.advertiserAccount ? "business account" : String(user.role || "").toLowerCase() === "seller" ? "vendor account" : "customer account";
    const greeting = user.firstName ? "Hello " + String(user.firstName).split(/\\s+/)[0] + "," : "Hello,";
    const textContent = greeting + "\\n\\nYour Kejetia Online Mall " + accountType + " verification code is " + code + ". It expires in 10 minutes. For your security, never share this OTP with anyone, including our staff. If you did not request this code, you can ignore this message.";
    await sendBrevoEmail({
      to: email,
      subject: "Kejetia Online Mall — " + accountType + " verification code",
      textContent,
      htmlContent: '<p>' + escapeHtml(greeting) + '</p><p>Your Kejetia Online Mall ' + escapeHtml(accountType) + ' verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">' + code + '</p><p>This code expires in 10 minutes. For your security, never share this OTP with anyone, including our staff.</p><p>If you did not request this code, you can ignore this message.</p><p>Kind regards,<br/>Kejetia Online Mall Support Team</p>'
    });
  } catch {
    await db.collection("email_verification_codes").deleteOne({ email });
    return NextResponse.json({ error: "We could not send the verification email. Please try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ message: "If the account needs verification, a new code will be sent." }, { headers: { "Cache-Control": "no-store" } });
}
