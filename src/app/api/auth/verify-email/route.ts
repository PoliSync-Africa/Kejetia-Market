
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { createSession } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { hashEmailVerificationCode } from "@/lib/brevo-email";
import { sendAccountWelcomeEmail } from "@/lib/account-welcome-email";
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
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: "Enter the email address and six-digit verification code." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const now = new Date();
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ error: "Email verification is temporarily unavailable. Please retry shortly." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  const rateKey = createHash("sha256").update("email-verification:" + email + ":ip:" + (trustedIp || "development")).digest("hex");
  if (!(await consumeAuthRateLimit(db, rateKey, 10, 60 * 60 * 1000, now))) {
    return NextResponse.json({ error: "Too many verification attempts from this network. Try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  }
  const record = await db.collection("email_verification_codes").findOne({ email, expiresAt: { $gt: now } });
  if (!record) return NextResponse.json({ error: "This code has expired or is invalid. Request a new verification code." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  if (Number(record.attempts || 0) >= 5) {
    await db.collection("email_verification_codes").deleteOne({ _id: record._id });
    return NextResponse.json({ error: "Too many incorrect attempts. Request a new code." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "600" } });
  }
  const codeHash = hashEmailVerificationCode(code);
  if (codeHash !== record.codeHash) {
    // Increment attempts atomically so concurrent guesses cannot overwrite one
    // another's count or bypass the five-attempt limit.
    const attemptUpdate = await db.collection("email_verification_codes").updateOne(
      {
        _id: record._id,
        codeHash: record.codeHash,
        expiresAt: { $gt: now },
        $or: [
          { attempts: { $lt: 5 } },
          { attempts: { $exists: false } },
          { attempts: null }
        ]
      },
      { $inc: { attempts: 1 } }
    );
    if (!attemptUpdate.modifiedCount) {
      return NextResponse.json({ error: "This code is invalid, expired, or already used. Request a new code if needed." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const updatedRecord = await db.collection("email_verification_codes").findOne(
      { _id: record._id },
      { projection: { attempts: 1 } }
    );
    const attempts = Number(updatedRecord?.attempts || 0);
    if (attempts >= 5) {
      await db.collection("email_verification_codes").deleteOne({ _id: record._id, attempts: { $gte: 5 } });
    }
    return NextResponse.json({ error: attempts >= 5 ? "Too many incorrect attempts. Request a new code." : "That verification code is incorrect." }, { status: attempts >= 5 ? 429 : 400, headers: { "Cache-Control": "no-store", ...(attempts >= 5 ? { "Retry-After": "600" } : {}) } });
  }

  const consumed = await db.collection("email_verification_codes").deleteOne({ _id: record._id, codeHash, expiresAt: { $gt: now } });
  if (!consumed.deletedCount) return NextResponse.json({ error: "This code has already been used. Request a new code if needed." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const user = await db.collection("users").findOneAndUpdate(
    {
      _id: record.userId,
      email,
      $or: [
        { emailVerificationRequired: true },
        { advertiserAccount: true, verified: { $ne: true }, emailVerifiedAt: { $exists: false } }
      ]
    },
    { $set: { emailVerificationRequired: false, emailVerifiedAt: now, updatedAt: now } },
    { returnDocument: "after" }
  );
  if (!user) return NextResponse.json({ error: "We could not verify this account. Please sign in or contact support." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const accountType = user.advertiserAccount ? "business" : String(user.role || "").toLowerCase() === "seller" ? "vendor" : "customer";
  const nextStep = accountType === "business"
    ? "Your email is verified. Your company application may still require review; we will notify you when its status changes."
    : accountType === "vendor"
      ? "Your account is verified. Vendor tools become available after any required account review is complete."
      : "Your account is verified and ready. You can sign in and start shopping.";
  if (user.email) {
    try {
      await sendAccountWelcomeEmail(user.email, String(user.firstName || ""), accountType, nextStep);
    } catch {
      console.error("Account welcome email delivery failed.");
    }
  }

  // Email verification creates a standard account session, not a privileged one.
  await destroySuperAdminSession();
  await createSession(user._id);
  return NextResponse.json({
    ok: true,
    user: { id: user._id.toString(), firstName: user.firstName, surname: user.surname, email: user.email || null, phone: user.phone || null, role: user.role, businessType: user.businessType || null, sellerStatus: user.sellerStatus || "not_seller", advertiserAccount: Boolean(user.advertiserAccount) },
    message: "Your email has been verified successfully."
  }, { headers: { "Cache-Control": "no-store" } });
}
