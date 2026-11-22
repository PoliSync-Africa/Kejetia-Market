import { createHash, randomInt } from "node:crypto";
import { escapeHtml, hashEmailVerificationCode, sendBrevoEmail } from "@/lib/brevo-email";
import { NextResponse } from "next/server";
import { cleanEmail, getCurrentUser, hashPassword } from "@/lib/auth";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { getDatabase } from "@/lib/mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";

export const dynamic = "force-dynamic";
const LEGAL_VERSION = "2026-10-29";

const SIGNUP_WINDOW_MS = 60 * 60 * 1000;

async function consumeSignupAttempt(db: Awaited<ReturnType<typeof getDatabase>>, key: string, limit: number, now: Date) {
  const cutoff = new Date(now.getTime() - SIGNUP_WINDOW_MS);
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("auth_rate_limits");
  await limits.updateOne(
    { key },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
        expiresAt: new Date(now.getTime() + SIGNUP_WINDOW_MS),
      },
    }],
    { upsert: true },
  );
  const record = await limits.findOne({ key }, { projection: { count: 1 } });
  return Number(record?.count || 0) <= limit;
}


function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return fail("Account service is not configured.", 503);
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") return fail("Request body is too large.", 413);
  if (parsedBody.kind !== "ok") return fail("Invalid request.");
  const body = parsedBody.value;
  const currentUser = await getCurrentUser();
  if (!currentUser) return fail("Create a Customer Account or sign in first. A Business Account must be linked to your existing Kejetia Market account.", 401);

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const businessName = typeof body.businessName === "string" ? body.businessName.trim().slice(0, 160) : "";
  const email = cleanEmail(body.email);
  const submittedPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = normalizeGhanaMobilePhone(submittedPhone) || "";
  if (!phone) return fail("Enter a valid Ghana mobile number in the exact format +233xxxxxxxxx.");
  const password = typeof body.password === "string" ? body.password : "";
  const country = typeof body.country === "string" ? body.country.trim().slice(0, 80) : "";
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 100) : "";
  const website = typeof body.website === "string" ? body.website.trim().slice(0, 500) : "";
  const registrationNumber = typeof body.registrationNumber === "string" ? body.registrationNumber.trim().slice(0, 120) : "";
  const legalConsent = body.legalConsent === true;
  const dateOfBirth = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  if (!firstName || !surname || !businessName || !country || !category) return fail("First name, surname, company name, country and business category are required.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid business email address. It will be your login username.");
  if (!phone) return fail("Enter a valid Ghana mobile number in the exact format +233xxxxxxxxx.");
  if (website && !/^https?:\/\//i.test(website)) return fail("Website must start with https:// or http://.");
  if (!currentUser && (password.length < 8 || password.length > 128)) return fail("Password must be 8–128 characters.");
  if (!currentUser) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return fail("Date of birth is required to confirm you are at least 18.");
    const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
    const nowDate = new Date();
    const today = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()));
    if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== dateOfBirth || birthDate >= today) return fail("Enter a valid date of birth.");
    let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
    if (today.getUTCMonth() < birthDate.getUTCMonth() || (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate())) age--;
    if (age < 18) return fail("You must be at least 18 to create an advertiser account.", 403);
  }

  if (!legalConsent || body.legalVersion !== LEGAL_VERSION) return fail("Review and accept the current Terms, Privacy Policy and advertising policies to create your account.");

  const db = await getDatabase();
  if (!currentUser) {
    const now = new Date();
    const identifierKey = createHash("sha256").update(`advertiser-signup-email:${email}`).digest("hex");
    const clientIp = getTrustedClientIp(request) || "unknown";
    const ipKey = createHash("sha256").update(`advertiser-signup-ip:${clientIp}`).digest("hex");
    const emailAllowed = await consumeSignupAttempt(db, identifierKey, 3, now);
    const ipAllowed = await consumeSignupAttempt(db, ipKey, 10, now);
    if (!emailAllowed || !ipAllowed) return fail("Too many business-account registration attempts. Please wait one hour before trying again.", 429);
  }
  if (currentUser && !canUseAdvertiserSelfService(currentUser.role, currentUser.sellerStatus)) {
    return fail("This signed-in account cannot create an advertiser profile. Please use an eligible customer or seller account.", 403);
  }

  const existingApplication = await db.collection("advertiser_applications").findOne({
    $or: [
      ...(currentUser ? [{ userId: currentUser._id }] : []),
      { email, status: { $in: ["pending", "approved"] } }
    ],
    status: { $in: ["pending", "approved"] }
  });
  if (existingApplication) {
    if (currentUser && String(existingApplication.userId) === String(currentUser._id)) {
      return fail("This login already has a pending or approved business account. Open your advertiser dashboard.", 409);
    }
    return fail("A business application already exists for this email. Sign in with the account that owns it or contact support.", 409);
  }

  const now = new Date();
  let accountId = currentUser?._id;
  let createdAccount = false;
  if (!currentUser) {
    const duplicate = await db.collection("users").findOne({ $or: [{ email }, { phone }] });
    if (duplicate) return fail("An account already exists with this email or phone. Sign in first, then create your business profile using that login.", 409);
    const userResult = await db.collection("users").insertOne({
      firstName, surname, email, phone, passwordHash: await hashPassword(password),
      role: "buyer", sellerStatus: "not_seller", verified: false, emailVerificationRequired: true,
      accountProfiles: [{ type: "personal", key: "personal", label: "Personal profile" }],
      advertiserAccount: true,
      legalAcceptance: { accepted: true, policyVersion: LEGAL_VERSION, acceptedAt: now, accountType: "advertiser" },
      createdAt: now, updatedAt: now
    });
    accountId = userResult.insertedId;
    createdAccount = true;
  } else {
    await db.collection("users").updateOne(
      { _id: currentUser._id },
      { $set: { advertiserAccount: true, updatedAt: now, "legalAcceptance.advertiser": { accepted: true, policyVersion: LEGAL_VERSION, acceptedAt: now } }, $addToSet: { accountProfiles: { type: "personal", key: "personal", label: "Personal profile" } } }
    );
  }

  try {
    const businessResult = await db.collection("advertiser_applications").insertOne({
      userId: accountId,
      advertiserUserId: accountId,
      businessName, contactName: `${firstName} ${surname}`, email, phone,
      country, category, website, registrationNumber,
      status: "approved", accountType: "business", approvedAt: now, approvedBy: "self-service-registration", createdAt: now, updatedAt: now
    });
    const notificationKey = `business-account-created:${businessResult.insertedId.toString()}`;
    try {
      await db.collection("notifications").updateOne(
        { key: notificationKey },
        { $setOnInsert: { key: notificationKey, recipientId: accountId, type: "business_update", businessId: businessResult.insertedId.toString(), event: "business_account_created", title: "Business Account created", message: `${businessName} has been linked to your existing Kejetia Market account. You can now manage advertisements; each campaign still requires applicable review and verified payment.`, metadata: { href: "/advertise" }, read: false, createdAt: now } },
        { upsert: true }
      );
    } catch {
      // Notification persistence is best-effort; account creation remains authoritative.
    }

    if (createdAccount && accountId) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      await db.collection("email_verification_codes").deleteMany({ email });
      await db.collection("email_verification_codes").insertOne({
        userId: accountId,
        email,
        codeHash: hashEmailVerificationCode(code),
        createdAt: now,
        expiresAt: new Date(now.getTime() + 10 * 60_000),
        attempts: 0,
        lastSentAt: now,
        windowStart: now,
        resendCount: 0
      });
      await sendBrevoEmail({
        to: email,
        subject: "Kejetia Online Mall — business account verification code",
        textContent: `Hello ${firstName.split(/\s+/)[0]}, your Kejetia Online Mall business account verification code is ${code}. It expires in 10 minutes. For your security, never share this OTP with anyone, including our staff. If you did not request this code, ignore this message.`,
        htmlContent: `<p>Hello ${escapeHtml(firstName.split(/\s+/)[0])},</p><p>Your Kejetia Online Mall business account verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 10 minutes. For your security, never share this OTP with anyone, including our staff.</p><p>If you did not request this code, ignore this message.</p><p>Kind regards,<br/>Kejetia Online Mall Support Team</p>`
      });
    }
  } catch {
    await db.collection("advertiser_applications").deleteOne({ userId: accountId, status: "pending" });
    if (createdAccount && accountId) {
      await db.collection("email_verification_codes").deleteMany({ email, userId: accountId });
      await db.collection("users").deleteOne({ _id: accountId });
    }
    return fail("We could not finish setting up your company account. Please try again.", 500);
  }

  if (createdAccount) {
    return NextResponse.json({
      requiresEmailVerification: true,
      email,
      message: "Your business account and company application have been saved. Enter the verification code sent to your email to finish registration."
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({
    ok: true,
    user: { firstName, surname, email, phone, role: currentUser?.role || "buyer", sellerStatus: currentUser?.sellerStatus || "not_seller", advertiserAccount: true },
    redirectTo: "/advertise",
    message: "Your Business Account has been linked to your existing login. You can now manage advertisements; individual campaigns still require review and verified payment."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
