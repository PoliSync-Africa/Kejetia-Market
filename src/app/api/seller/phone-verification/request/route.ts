import { randomInt, randomUUID, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySignedGooglePayload } from "@/lib/google-oauth";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { hashSellerPhoneCode, isSellerPhoneVerificationConfigured, normalizeGhanaMobilePhone, sendSellerPhoneVerificationSms, type SellerPhoneVerificationChallenge } from "@/lib/seller-phone-verification";
import { hashSellerEmailToken, type SellerEmailVerificationChallenge } from "@/lib/seller-email-verification";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok") return errorResponse("Invalid request body.", 400);
  const body = parsed.value;
  if (!body || typeof body !== "object" || Array.isArray(body)) return errorResponse("Invalid request.", 400);

  const phone = normalizeGhanaMobilePhone(body.phone);
  const emailVerificationChallengeId = typeof body.emailVerificationChallengeId === "string" ? body.emailVerificationChallengeId.trim() : "";
  const emailVerificationToken = typeof body.emailVerificationToken === "string" ? body.emailVerificationToken.trim() : "";
  const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const signedInUser = await getCurrentUser();
  const email = signedInUser?.email?.trim().toLowerCase() || requestedEmail;
  if (!phone) return errorResponse("Enter a valid Ghana mobile number in the exact format +233xxxxxxxxx.", 400);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse("A valid email address is required for seller registration.", 400);
  }
  if (signedInUser?.email && requestedEmail && signedInUser.email.toLowerCase() !== requestedEmail) {
    return errorResponse("Use the email address already associated with your signed-in account.", 400);
  }
  if (signedInUser && !["buyer", "seller"].includes(signedInUser.role)) {
    return errorResponse("This account cannot start seller phone verification.", 403);
  }

  // A short-lived, signed Google signup cookie proves the email address without
  // requiring a redundant email OTP. Signed-in accounts may also verify their
  // optional phone later, provided their existing email is already verified.
  const googleSignupToken = (await cookies()).get("kejetia_google_signup_pending")?.value;
  const authSecret = process.env.AUTH_SECRET;
  const googlePending = googleSignupToken && authSecret && authSecret.length >= 32
    ? verifySignedGooglePayload<{ email?: string; expiresAt?: number }>(googleSignupToken, authSecret)
    : null;
  const googleEmailVerified = Boolean(
    googlePending &&
    googlePending.email === email &&
    Number.isFinite(googlePending.expiresAt) &&
    Number(googlePending.expiresAt) > Date.now()
  );

  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Mobile verification is temporarily unavailable. Please retry shortly." }, { status: 503, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  if (!isSellerPhoneVerificationConfigured()) {
    return errorResponse("Mobile verification is not configured yet. Add ARKESEL_API_KEY, ARKESEL_SENDER_ID and a strong AUTH_SECRET / EMAIL_VERIFICATION_CODE_PEPPER before enabling seller registration.", 503);
  }

  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const signedInAccount = signedInUser
    ? await db.collection("users").findOne({ _id: signedInUser._id }, { projection: { email: 1, emailVerifiedAt: 1, verified: 1 } })
    : null;
  const signedInEmailVerified = Boolean(
    signedInUser &&
    signedInAccount &&
    typeof signedInAccount.email === "string" &&
    signedInAccount.email.trim().toLowerCase() === email &&
    (signedInAccount.emailVerifiedAt instanceof Date || signedInAccount.verified === true)
  );
  if (!googleEmailVerified && !signedInEmailVerified) {
    let emailTokenHash: string;
    try {
      emailTokenHash = hashSellerEmailToken(emailVerificationToken);
    } catch {
      return errorResponse("Email verification is not configured securely. Please contact support.", 503);
    }
    const verifiedEmail = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").findOne({
      _id: emailVerificationChallengeId,
      email,
      ...(signedInUser ? { userId: signedInUser._id } : { userId: { $exists: false } }),
      verifiedAt: { $type: "date" },
      verificationTokenHash: emailTokenHash,
      expiresAt: { $gt: now }
    });
    if (!verifiedEmail) return errorResponse("Verify your email address before requesting a mobile verification code.", 400);
  }

  const emailPattern = new RegExp("^" + escapeRegex(email) + "$", "i");
  const phoneVariants = [...new Set([phone, phone.replace(/^\+/, ""), "0" + phone.slice(4), phone.slice(4)])];
  const duplicateAccount = await db.collection("users").findOne({
    ...(signedInUser ? { _id: { $ne: signedInUser._id } } : {}),
    $or: [{ email: { $regex: emailPattern } }, { phone: { $in: phoneVariants } }]
  }, { projection: { _id: 1 } });
  if (duplicateAccount) return errorResponse("This email address or phone number is already linked to another account. Sign in instead of creating a duplicate account.", 409);

  const phoneRateKey = createHash("sha256").update("seller-phone-otp:" + phone).digest("hex");
  const phoneAllowed = await consumeAuthRateLimit(db, phoneRateKey, 4, 60 * 60 * 1000, now);
  const ipRateKey = createHash("sha256").update("seller-phone-otp-ip:" + (trustedIp || "development")).digest("hex");
  const ipAllowed = await consumeAuthRateLimit(db, ipRateKey, 12, 60 * 60 * 1000, now);
  if (!phoneAllowed || !ipAllowed) {
    return NextResponse.json({ error: "Too many verification requests. Try again later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });
  }

  const priorQuery: Record<string, unknown> = {
    phone,
    email,
    createdAt: { $gt: new Date(now.getTime() - 60_000) },
    ...(signedInUser ? { userId: signedInUser._id } : { userId: { $exists: false } }),
  };
  const recent = await db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges").findOne(priorQuery, { projection: { _id: 1 } });
  if (recent) {
    return NextResponse.json({ error: "Please wait one minute before requesting another code." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  let codeHash: string;
  try {
    codeHash = hashSellerPhoneCode(code);
  } catch {
    return errorResponse("Mobile verification is not configured securely. Please contact support.", 503);
  }

  const challengeId = randomUUID();
  const collection = db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges");
  await collection.insertOne({
    _id: challengeId,
    phone,
    email,
    ...(signedInUser ? { userId: signedInUser._id } : {}),
    codeHash,
    attempts: 0,
    createdAt: now,
    expiresAt: new Date(now.getTime() + 10 * 60_000),
  });

  const sent = await sendSellerPhoneVerificationSms(phone, code, signedInUser?.firstName || (typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : ""), !signedInUser || String(signedInUser.role).toLowerCase() === "seller" ? "vendor" : "customer");
  if (!sent.ok) {
    await collection.deleteOne({ _id: challengeId });
    return errorResponse(
      sent.reason === "not_configured"
        ? "Mobile verification is not configured yet. Add ARKESEL_API_KEY and ARKESEL_SENDER_ID to the production environment before enabling seller registration."
        : "We could not send the verification SMS. Check the mobile number and try again.",
      sent.reason === "not_configured" ? 503 : 502,
    );
  }

  return NextResponse.json({
    challengeId,
    expiresInSeconds: 600,
    message: "Your vendor verification code has been sent. It expires in 10 minutes. Never share it with anyone.",
  }, { status: 201, headers: NO_STORE });
}
