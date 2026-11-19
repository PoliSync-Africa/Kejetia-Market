import { createHash, randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo-email";
import { hashSellerEmailCode, isSellerEmailVerificationConfigured, type SellerEmailVerificationChallenge } from "@/lib/seller-email-verification";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

function escapedRegex(value: string) {
  return value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return errorResponse("Invalid request body.", 400);
  }

  const body = parsed.value as Record<string, unknown>;
  const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const requestedFirstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const signedInUser = await getCurrentUser();
  const email = signedInUser?.email?.trim().toLowerCase() || requestedEmail;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return errorResponse("Enter a valid email address.", 400);
  if (signedInUser?.email && requestedEmail && signedInUser.email.trim().toLowerCase() !== requestedEmail) {
    return errorResponse("Use the email address already associated with your signed-in account.", 400);
  }
  if (signedInUser && !["buyer", "seller"].includes(String(signedInUser.role).toLowerCase())) {
    return errorResponse("This account cannot start seller email verification.", 403);
  }
  if (!isSellerEmailVerificationConfigured()) {
    return errorResponse("Email verification is not configured yet. Check BREVO_API_KEY and the verification-code secret before enabling seller registration.", 503);
  }

  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Email verification is temporarily unavailable. Please retry shortly." }, { status: 503, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const emailPattern = new RegExp("^" + escapedRegex(email) + "$", "i");
  const existingAccount = await db.collection("users").findOne({
    ...(signedInUser ? { _id: { $ne: signedInUser._id } } : {}),
    email: { $regex: emailPattern }
  }, { projection: { _id: 1 } });
  if (existingAccount) {
    return errorResponse("This email address is already registered. Sign in to that account instead of creating another account.", 409);
  }

  const emailRateKey = createHash("sha256").update("seller-email-otp:" + email).digest("hex");
  const ipRateKey = createHash("sha256").update("seller-email-otp-ip:" + (trustedIp || "development")).digest("hex");
  const emailAllowed = await consumeAuthRateLimit(db, emailRateKey, 4, 60 * 60 * 1000, now);
  const ipAllowed = await consumeAuthRateLimit(db, ipRateKey, 12, 60 * 60 * 1000, now);
  if (!emailAllowed || !ipAllowed) {
    return NextResponse.json({ error: "Too many email verification requests. Try again later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });
  }

  const scope = signedInUser ? { userId: signedInUser._id } : { userId: { $exists: false } };
  const userBinding = signedInUser ? { userId: signedInUser._id } : {};
  const recent = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").findOne({
    email, ...scope, createdAt: { $gt: new Date(now.getTime() - 60_000) }
  }, { projection: { _id: 1 } });
  if (recent) return NextResponse.json({ error: "Please wait one minute before requesting another code." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  let codeHash: string;
  try { codeHash = hashSellerEmailCode(code); }
  catch { return errorResponse("Email verification is not configured securely. Please contact support.", 503); }

  const challengeId = randomUUID();
  const collection = db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges");
  await collection.deleteMany({ email, ...scope });
  await collection.insertOne({
    _id: challengeId, email, ...userBinding, codeHash, attempts: 0,
    createdAt: now, expiresAt: new Date(now.getTime() + 10 * 60_000)
  });

  try {
    const name = signedInUser?.firstName || requestedFirstName;
    const greeting = name ? "Hello " + name.split(/\s+/)[0] + "," : "Hello,";
    const isVendorFlow = !signedInUser || String(signedInUser.role).toLowerCase() === "seller";
    const accountLabel = isVendorFlow ? "vendor registration" : "customer account";
    const htmlContent = '<div style="font-family:Arial,Helvetica,sans-serif;color:#172033;max-width:560px;margin:0 auto;padding:24px"><p>' + escapeHtml(greeting) + '</p><h1 style="font-size:22px">Verify your email address</h1><p>Please use this one-time code to continue your ' + accountLabel + ' with Kejetia Online Mall:</p><div style="padding:18px;text-align:center;border-radius:12px;background:#fff7ed;color:#9a3412;font-size:30px;font-weight:800;letter-spacing:7px">' + code + '</div><p style="font-size:14px;color:#475569">This code expires in 10 minutes. For your security, never share this OTP with anyone, including our staff.</p><p style="font-size:12px;color:#64748b">If you did not request this code, you can ignore this message.</p><p>Kind regards,<br/>Kejetia Online Mall Support Team</p></div>';
    await sendBrevoEmail({
      to: email,
      subject: "Kejetia Online Mall — " + (isVendorFlow ? "vendor" : "customer") + " email verification code",
      textContent: greeting + "\n\nYour Kejetia Online Mall " + accountLabel + " email verification code is " + code + ". It expires in 10 minutes. For your security, never share this OTP with anyone, including our staff. If you did not request it, ignore this message.",
      htmlContent
    });
  } catch {
    await collection.deleteOne({ _id: challengeId });
    return errorResponse("We could not send the email verification code. Check the email address and try again.", 502);
  }

  return NextResponse.json({
    challengeId,
    expiresInSeconds: 600,
    message: "Email verification code sent. It expires in 10 minutes."
  }, { status: 201, headers: NO_STORE });
}
