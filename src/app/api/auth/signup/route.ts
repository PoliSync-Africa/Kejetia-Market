import { createHash, randomUUID } from "node:crypto";
 
import { hashSellerEmailToken, type SellerEmailVerificationChallenge } from "@/lib/seller-email-verification";
import { sendVendorRegistrationConfirmationEmail } from "@/lib/seller-confirmation-email";
import { sendAccountWelcomeEmail } from "@/lib/account-welcome-email";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";
import { cleanEmail, createSession, hashPassword } from "@/lib/auth";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { hashSellerPhoneToken, normalizeGhanaMobilePhone, type SellerPhoneVerificationChallenge } from "@/lib/seller-phone-verification";
import { encryptSellerPayoutDetails, getSellerPayoutEncryptionKey } from "@/lib/seller-payout-security";
import { isSupportedPaystackGhanaBank } from "@/lib/paystack-banks";
import { verifySignedGooglePayload } from "@/lib/google-oauth";
import { assertSellerStoreNameIndex, isSellerStoreNameDuplicateError, isSellerStoreNameTaken, normalizeStoreName } from "@/lib/seller-store-name";
import { verifyGhanaCardNameAndDob } from "@/lib/seller-ghana-card-ai";
import { createGhanaCardApplicantDetailsFingerprint } from "@/lib/seller-ghana-card-normalization";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LEGAL_VERSION = "2026-10-27";
const SELLER_LEGAL_VERSION = "2026-11-07";
const BUSINESS_TYPES = ["retail", "wholesale", "suppliers", "manufacturers"] as const;
const OWNERSHIP_TYPES = ["individual", "company"] as const;
const REFERRAL_SOURCES = ["facebook", "tiktok", "instagram", "google", "friend", "whatsapp", "advertisement", "radio", "television", "influencer", "event", "other"] as const;
const GOOGLE_SIGNUP_COOKIE = "kejetia_google_signup_pending";

function clearGoogleSignupCookie(response: NextResponse) {
  response.cookies.set(GOOGLE_SIGNUP_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api",
    maxAge: 0
  });
  return response;
}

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

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function textValue(value: FormDataEntryValue | null | unknown) {
  return typeof value === "string" ? value.trim() : "";
}

const GHANA_SELLER_REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"] as const;
type SignupGpsVerification = { latitude: number; longitude: number; accuracy: number; region: string; placeName: string };

function normalizeSellerRegion(value: string) {
  return value.trim().toLocaleLowerCase("en").replace(/\s+region$/i, "").replace(/\s+/g, " ");
}

async function verifySignupShopGpsLocation(value: unknown): Promise<SignupGpsVerification> {
  let gpsValue = value;
  if (typeof gpsValue === "string") {
    try { gpsValue = JSON.parse(gpsValue); } catch { throw new Error("SELLER_GPS_INVALID"); }
  }
  if (!gpsValue || typeof gpsValue !== "object") throw new Error("SELLER_GPS_REQUIRED");
  const gps = gpsValue as Record<string, unknown>;
  const { latitude, longitude, accuracy } = gps;
  const capturedAt = typeof gps.capturedAt === "string" ? new Date(gps.capturedAt) : null;
  if (typeof latitude !== "number" || typeof longitude !== "number" || typeof accuracy !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
      accuracy <= 0 || accuracy > 1000 || !capturedAt || Number.isNaN(capturedAt.getTime()) ||
      Math.abs(Date.now() - capturedAt.getTime()) > 10 * 60 * 1000) {
    throw new Error("SELLER_GPS_INVALID");
  }
  let response: Response;
  try {
    response = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=10&lat=" +
      encodeURIComponent(String(latitude)) + "&lon=" + encodeURIComponent(String(longitude)), {
      headers: { "User-Agent": "KejetiaMarketSellerLocationVerification/1.0 (seller onboarding)" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
  } catch { throw new Error("SELLER_GPS_LOOKUP_UNAVAILABLE"); }
  if (!response.ok) throw new Error("SELLER_GPS_LOOKUP_UNAVAILABLE");
  let result: { address?: Record<string, unknown>; display_name?: string };
  try { result = await response.json() as { address?: Record<string, unknown>; display_name?: string }; }
  catch { throw new Error("SELLER_GPS_LOOKUP_UNAVAILABLE"); }
  const address = result.address;
  if (!address) throw new Error("SELLER_GPS_REGION_UNRESOLVED");
  if (typeof address.country_code !== "string" || address.country_code.toLowerCase() !== "gh") throw new Error("SELLER_GPS_OUTSIDE_ALLOWED_REGION");
  const normalizedRegions = [address.state, address.region].filter((item): item is string => typeof item === "string").map(normalizeSellerRegion);
  const region = GHANA_SELLER_REGIONS.find((allowed) => normalizedRegions.includes(normalizeSellerRegion(allowed)));
  if (!region) throw new Error("SELLER_GPS_REGION_UNRESOLVED");
  return { latitude, longitude, accuracy, region, placeName: typeof result.display_name === "string" ? result.display_name.slice(0, 300) : "" };
}

const MAX_SIGNUP_JSON_BYTES = 16 * 1024;
const MAX_SIGNUP_MULTIPART_BYTES = 128 * 1024 * 1024;

async function readRequestWithLimit(request: Request, maxBytes: number): Promise<Request | null> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return null;
  if (!request.body) return new Request(request.url, { method: request.method, headers: request.headers });

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const headers = new Headers(request.headers);
  headers.set("content-length", String(totalBytes));
  return new Request(request.url, { method: request.method, headers, body: Buffer.concat(chunks, totalBytes) });
}

function hasPdfSignature(bytes: Buffer) {
  return bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
}

async function uploadSellerDocument(client: S3Client, bucket: string, userId: ObjectId, file: File, label: string, allowPdf = false) {
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) throw new Error(label + " must be 15 MB or smaller.");
  const source = Buffer.from(await file.arrayBuffer());
  let body: Buffer;
  let extension: string;
  let contentType: string;
  let sourceFormat: string;

  if (allowPdf && hasPdfSignature(source)) {
    body = source;
    extension = "pdf";
    contentType = "application/pdf";
    sourceFormat = "pdf";
  } else {
    try {
      const normalized = await normalizeImageBuffer(source, "document");
      body = normalized.buffer;
      extension = normalized.extension;
      contentType = normalized.contentType;
      sourceFormat = normalized.sourceFormat;
    } catch (error) {
      if (error instanceof ImageProcessingError && error.code === "too_large") throw new Error(label + " must be 15 MB or smaller.");
      throw new Error(label + " must be a readable JPG, PNG or WebP image" + (allowPdf ? " or PDF." : "."));
    }
  }

  const key = "seller-verification/" + userId.toString() + "/" + label + "-" + randomUUID() + "." + extension;
  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    Metadata: { uploadedBy: userId.toString(), documentType: label, sourceFormat }
  }));
  return key;
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return jsonError("Account service is not configured.", 503);

  // Apply the trusted-IP budget before reading or parsing a potentially large multipart body.
  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json(
      { error: "Registration is temporarily unavailable. Please try again shortly." },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } }
    );
  }
  const ipKey = trustedIp ? createHash("sha256").update(`signup-ip:${trustedIp}`).digest("hex") : "";
  if (ipKey && !(await consumeSignupAttempt(db, ipKey, 15, new Date()))) {
    return jsonError("Too many account creation attempts. Please wait one hour before trying again.", 429);
  }

  const isMultipart = request.headers.get("content-type")?.toLowerCase().includes("multipart/form-data") === true;
  let body: Record<string, unknown> | null = null;
  let form: FormData | null = null;
  const sellerFiles: Record<string, File | null> = { cardFront: null, cardBack: null, passportPhoto: null };

  const maxSignupBytes = isMultipart ? MAX_SIGNUP_MULTIPART_BYTES : MAX_SIGNUP_JSON_BYTES;
  const boundedRequest = await readRequestWithLimit(request, maxSignupBytes);
  if (!boundedRequest) return jsonError("Registration request is too large.", 413);

  if (isMultipart) {
    try {
      form = await boundedRequest.formData();
      body = {};
      for (const [key, value] of form.entries()) {
        if (value instanceof File) {
          if (key === "ghanaCardFront") sellerFiles.cardFront = value;
          else if (key === "ghanaCardBack") sellerFiles.cardBack = value;
          else if (key === "passportPhoto") sellerFiles.passportPhoto = value;
        } else {
          body[key] = value;
        }
      }
    } catch {
      return jsonError("Invalid registration form. Please check the fields and try again.");
    }
  } else {
    const parsed = await boundedRequest.json().catch(() => null);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  }

  if (!body) return jsonError("Invalid request.");

  const requestedAccountType = body.accountType === "seller" ? "seller" : body.accountType === "buyer" || body.accountType === undefined ? "buyer" : null;
  if (!requestedAccountType || (requestedAccountType === "seller" && !isMultipart) || (requestedAccountType === "buyer" && isMultipart)) {
    return jsonError("Choose Buyer or Seller and use the matching registration form.", 400);
  }

  const firstName = textValue(body.firstName).slice(0, 60);
  const surname = textValue(body.surname).slice(0, 60);
  const wantsSeller = body.accountType === "seller";
  const payoutMethod = wantsSeller ? textValue(body.payoutMethod || "later").toLowerCase() : "later";
  const payoutProvider = textValue(body.payoutProvider).slice(0, 60);
  const payoutBankName = textValue(body.payoutBankName).slice(0, 100);
  const payoutBankCode = textValue(body.payoutBankCode).slice(0, 40);
  const payoutAccountHolderName = textValue(body.payoutAccountHolderName).replace(/\s+/g, " ").slice(0, 120);
  const payoutAccountNumberInput = textValue(body.payoutAccountNumber);
  const submittedCountry = textValue(body.country || "Ghana").trim();
  if (wantsSeller && submittedCountry !== "Ghana") return jsonError("Seller registration is currently available in Ghana only.", 400);
  const email = cleanEmail(body.email);
  const submittedPhone = textValue(body.phone);
  const phone = submittedPhone ? (normalizeGhanaMobilePhone(submittedPhone) || "") : "";
  if ((wantsSeller || submittedPhone) && !phone) {
    return jsonError("Enter a valid Ghana mobile number in the exact format +233xxxxxxxxx.");
  }
  const password = typeof body.password === "string" ? body.password : "";
  const businessType = textValue(body.businessType).toLowerCase();
  const ownershipType = textValue(body.ownershipType).toLowerCase();
  const companyName = textValue(body.companyName).slice(0, 150);
  const referralSource = textValue(body.referralSource).toLowerCase();
  const referralOther = textValue(body.referralOther).slice(0, 160);
  const whatsappSameAsPhone = body.whatsappSameAsPhone === true || body.whatsappSameAsPhone === "true";
  const submittedWhatsappPhone = textValue(body.whatsappPhone);
  const whatsappPhone = whatsappSameAsPhone ? phone : (submittedWhatsappPhone ? (normalizeGhanaMobilePhone(submittedWhatsappPhone) || "") : "");
  if (wantsSeller && !whatsappSameAsPhone && submittedWhatsappPhone && !whatsappPhone) return jsonError("Enter a valid WhatsApp number or leave it blank to offer phone contact only.");
  if (wantsSeller && referralSource && !REFERRAL_SOURCES.includes(referralSource as (typeof REFERRAL_SOURCES)[number])) return jsonError("Choose a valid referral source or leave it blank.");
  if (wantsSeller && referralSource === "other" && !referralOther) return jsonError("Please specify where you heard about Kejetia Online Mall.");
  if (wantsSeller && referralSource !== "other" && referralOther) return jsonError("Only provide an explanation when you select Other.");
  const phoneVerificationChallengeId = textValue(body.phoneVerificationChallengeId);
  const phoneVerificationToken = textValue(body.phoneVerificationToken);
  const emailVerificationChallengeId = textValue(body.emailVerificationChallengeId);
  const emailVerificationToken = textValue(body.emailVerificationToken);
  const ageEligibilityConsent = body.ageEligibilityConsent === true || body.ageEligibilityConsent === "true";
  const dateOfBirth = textValue(body.dateOfBirth);
  const ghanaCardNumber = textValue(body.ghanaCardNumber).toUpperCase();
  const verifyIdentityNow = body.verifyIdentityNow === true || body.verifyIdentityNow === "true" || (body.verifyIdentityNow === undefined && Boolean(ghanaCardNumber));
  const sellerConsent = body.sellerConsent === true || body.sellerConsent === "true";
  const legalConsent = body.legalConsent === true || body.legalConsent === "true";
  const legalVersion = textValue(body.legalVersion);
  const expectedLegalVersion = wantsSeller ? SELLER_LEGAL_VERSION : LEGAL_VERSION;

  if (!firstName || !surname) return jsonError("First name and surname are required.");
  if (!legalConsent || legalVersion !== expectedLegalVersion) {
    return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return jsonError("Date of birth is required.");

  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== dateOfBirth) {
    return jsonError("Enter a valid date of birth.");
  }

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (birthDate >= todayUtc) return jsonError("Date of birth must be in the past.");

  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  if (todayUtc.getUTCMonth() < birthDate.getUTCMonth() || (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() < birthDate.getUTCDate())) age--;

  if (age < (wantsSeller ? 21 : 18)) {
    return jsonError(
      wantsSeller
        ? "Vendor registration is available only to applicants aged 21 or older."
        : "A parent or legal guardian must complete the required consent process before a person under 18 can create an account. Please contact Kejetia Online Mall support for guidance.",
      403
    );
  }
  if (!email) return jsonError("An email address is required to create an account.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonError("Enter a valid email address.");
  if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) return jsonError("Enter a valid phone number, including the country code when needed.");
  if (wantsSeller && (!email || !phone)) return jsonError("Seller accounts require an email address and a verified Ghana mobile number.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return jsonError("Password must include an uppercase letter, a lowercase letter, a number and a special character.");
  }

  const sellerDetails = {
    ownershipType,
    companyName,
    dispatchLocation: textValue(body.dispatchLocation).slice(0, 200),
    referralSource: REFERRAL_SOURCES.includes(referralSource as (typeof REFERRAL_SOURCES)[number]) ? referralSource : "",
    referralOther: referralSource === "other" ? referralOther : "",
    whatsappPhone,
    whatsappSameAsPhone,
    ghanaPostGpsAddress: textValue(body.ghanaPostGpsAddress).toUpperCase().slice(0, 30),
    shopLocation: textValue(body.shopLocation).slice(0, 200),
    townCity: textValue(body.townCity).slice(0, 100),
    storeName: textValue(body.storeName).slice(0, 100),
    publishStoreName: body.publishStoreName === true || body.publishStoreName === "true",
    description: textValue(body.description).slice(0, 1000),
    country: wantsSeller ? "Ghana" : submittedCountry.slice(0, 80),
    region: textValue(body.region).slice(0, 80),
    businessCertificateNumber: textValue(body.businessCertificateNumber).slice(0, 100)
  };

  const identityFiles = {
    ghanaCardFront: sellerFiles.cardFront,
    ghanaCardBack: sellerFiles.cardBack,
    passportPhoto: sellerFiles.passportPhoto
  };
  const businessDocumentFiles = (form?.getAll("businessDocuments") || []).filter((value): value is File => value instanceof File && value.size > 0).slice(0, 5);

  const signupIdentifier = email || phone;
  const identifierKey = createHash("sha256").update(`signup-identifier:${signupIdentifier}`).digest("hex");
  const identifierAllowed = await consumeSignupAttempt(db, identifierKey, 3, now);
  if (!identifierAllowed) {
    return jsonError("Too many account creation attempts. Please wait one hour before trying again.", 429);
  }

  const normalizedStoreName = wantsSeller ? normalizeStoreName(sellerDetails.storeName) : "";
  if (wantsSeller) {
    try {
      await assertSellerStoreNameIndex(db);
      if (await isSellerStoreNameTaken(db, sellerDetails.storeName)) {
        return jsonError("This shop name is already taken. Please choose another name.", 409);
      }
    } catch (error) {
      if (error instanceof Error && error.message === "SELLER_STORE_NAME_INDEX_NOT_READY") {
        return jsonError("Shop-name integrity setup is not complete yet. Seller registration is temporarily unavailable; please try again later.", 503);
      }
      return jsonError("Shop-name uniqueness could not be verified. Please try again later.", 503);
    }
  }
  const emailPattern = email ? new RegExp("^" + email.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&") + "$", "i") : null;
  const phoneVariants = phone
    ? [...new Set([phone, phone.replace(/^\+/, ""), "0" + phone.slice(4), phone.slice(4)])]
    : [];
  const duplicate = await db.collection("users").findOne({
    $or: [...(emailPattern ? [{ email: { $regex: emailPattern } }] : []), ...(phoneVariants.length ? [{ phone: { $in: phoneVariants } }] : [])]
  });
  if (duplicate) return jsonError("An account already exists with those details. Sign in instead of creating a duplicate account.", 409);

  // A Google signup may attach the verified provider subject only through this
  // short-lived signed cookie. Never accept a provider subject from request data.
  let googleSubject: string | null = null;
  const googleSignupToken = (await cookies()).get(GOOGLE_SIGNUP_COOKIE)?.value;
  if (googleSignupToken) {
    const authSecret = process.env.AUTH_SECRET;
    const pending = authSecret && authSecret.length >= 32
      ? verifySignedGooglePayload<{ sub?: string; email?: string; expiresAt?: number }>(googleSignupToken, authSecret)
      : null;
    if (!pending || typeof pending.sub !== "string" || !pending.sub || pending.email !== email ||
        !Number.isFinite(pending.expiresAt) || Number(pending.expiresAt) <= Date.now()) {
      return jsonError("Your Google sign-up session is invalid or expired. Start Google sign-up again.", 400);
    }
    const alreadyLinked = await db.collection("users").findOne({ googleSubject: pending.sub });
    if (alreadyLinked) {
      return jsonError("This Google account is already linked to an account. Sign in with Google instead.", 409);
    }
    googleSubject = pending.sub;
  }

  let phoneVerificationRecord: SellerPhoneVerificationChallenge | null = null;
  let emailVerificationRecord: SellerEmailVerificationChallenge | null = null;
  let emailVerificationTokenHash = "";
  {
    // Google has already verified the email claim. The signed, short-lived
    // pending cookie is the proof; never trust a client-supplied Google subject.
    if (!googleSubject) {
      if (!emailVerificationChallengeId || !emailVerificationToken) return jsonError("Verify your email address before creating your account.");
      try { emailVerificationTokenHash = hashSellerEmailToken(emailVerificationToken); }
      catch { return jsonError("Email verification is not configured securely. Please contact support.", 503); }
      emailVerificationRecord = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").findOne({
        _id: emailVerificationChallengeId,
        email,
        userId: { $exists: false },
        verifiedAt: { $type: "date" },
        verificationTokenHash: emailVerificationTokenHash,
        expiresAt: { $gt: now }
      });
      if (!emailVerificationRecord) return jsonError("Your email verification has expired or does not match this email address. Verify your email again.", 400);
    }

    // Phone OTP is mandatory for sellers, but optional for buyer accounts.
    // If a buyer elects to verify their phone, validate the proof before saving it
    // as verified. An unverified optional number is never marked phoneVerifiedAt.
    if (wantsSeller && (!phoneVerificationChallengeId || !phoneVerificationToken)) {
      return jsonError("Verify your Ghana mobile number before submitting your seller registration.");
    }
    if (phoneVerificationChallengeId && phoneVerificationToken) {
      if (!phone) return jsonError("Enter your Ghana mobile number before verifying it.");
      let tokenHash: string;
      try {
        tokenHash = hashSellerPhoneToken(phoneVerificationToken);
      } catch {
        return jsonError("Mobile verification is not configured securely. Please contact support.", 503);
      }
      phoneVerificationRecord = await db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges").findOne({
        _id: phoneVerificationChallengeId,
        phone,
        email,
        userId: { $exists: false },
        verifiedAt: { $type: "date" },
        verificationTokenHash: tokenHash,
        expiresAt: { $gt: now }
      });
      if (!phoneVerificationRecord) return jsonError("Your mobile verification has expired or does not match this email and number. Verify your phone again.", 400);
    }
  }

  let verifiedShopGps: SignupGpsVerification | null = null;
  let ghanaCardAiVerification: { nameMatch: true; dateOfBirthMatch: true; provider: "gemini"; model: string; verifiedAt: Date } | null = null;
  if (wantsSeller) {
    if (!["later", "bank", "mobile_money"].includes(payoutMethod)) return jsonError("Choose a valid seller payout method.");
    if (payoutMethod !== "later") {
      if (payoutAccountHolderName.length < 2 || /[<>\u0000-\u001f]/.test(payoutAccountHolderName)) return jsonError("Enter a valid payout account holder name.");
      if (!getSellerPayoutEncryptionKey()) return jsonError("Payout account security is not configured. Choose to set this up later or contact support.", 503);
      if (payoutMethod === "bank") {
        if (!payoutBankName || !payoutBankCode || !/^[a-zA-Z0-9][a-zA-Z0-9 -]{3,33}$/.test(payoutAccountNumberInput.trim())) return jsonError("Choose a supported bank and enter a valid bank account number.");
        try {
          if (!(await isSupportedPaystackGhanaBank(payoutBankName, payoutBankCode))) return jsonError("Choose a bank from Paystack's current supported Ghana bank list.");
        } catch {
          return jsonError("Paystack's live bank directory is unavailable. Choose another payout method or try again later.", 503);
        }
      } else {
        if (!["MTN Mobile Money", "Telecel Cash", "AT Money"].includes(payoutProvider) || !normalizeGhanaMobilePhone(payoutAccountNumberInput)) return jsonError("Choose a supported mobile-money network and enter a valid Ghana mobile number.");
      }
    }
    if (!OWNERSHIP_TYPES.includes(ownershipType as (typeof OWNERSHIP_TYPES)[number])) return jsonError("Choose Individual or Company as your seller account type.");
    if (ownershipType === "company" && !companyName) {
      return jsonError("Company accounts require the registered company name. The business certificate number is optional.");
    }
    if (!BUSINESS_TYPES.includes(businessType as (typeof BUSINESS_TYPES)[number])) return jsonError("Choose a valid business type.");
    if (referralSource && !REFERRAL_SOURCES.includes(referralSource as (typeof REFERRAL_SOURCES)[number])) return jsonError("Choose a valid referral source.");
    if (verifyIdentityNow && !/^GHA-[0-9]{9}-[0-9]$/.test(ghanaCardNumber)) return jsonError("Enter a valid Ghana Card number to request identity verification, or choose to verify later.");
    // Use UTC calendar dates consistently with the shared age validation above.
    // Local server timezones must not change eligibility around midnight or birthdays.
    const birth = new Date(dateOfBirth + "T00:00:00.000Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(birth.getTime()) || birth.toISOString().slice(0, 10) !== dateOfBirth) return jsonError("Enter a valid date of birth.");
    const today = new Date();
    const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    let age = todayUtc.getUTCFullYear() - birth.getUTCFullYear();
    if (todayUtc.getUTCMonth() < birth.getUTCMonth() || (todayUtc.getUTCMonth() === birth.getUTCMonth() && todayUtc.getUTCDate() < birth.getUTCDate())) age--;
    if (birth >= todayUtc || age < 21) return jsonError("Seller registration is available only to applicants aged 21 or older.");
    if (!phone) return jsonError("A phone number is required for seller verification.");
    if (!sellerDetails.shopLocation || !sellerDetails.storeName || !sellerDetails.country || !sellerDetails.townCity.trim() || !GHANA_SELLER_REGIONS.some((allowed) => normalizeSellerRegion(allowed) === normalizeSellerRegion(sellerDetails.region))) {
      return jsonError("Complete your shop address, town/city and shop name, and select one of Ghana’s 16 regions. GhanaPostGPS and dispatch addresses are optional.");
    }
    if (body.shopGps !== undefined && body.shopGps !== null && body.shopGps !== "" && body.shopGps !== "null") {
      try {
        verifiedShopGps = await verifySignupShopGpsLocation(body.shopGps);
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "SELLER_GPS_REQUIRED" || code === "SELLER_GPS_INVALID") {
          return jsonError("The optional GPS reading is invalid. Recapture it or continue without GPS.");
        }
        if (code === "SELLER_GPS_OUTSIDE_ALLOWED_REGION") {
          return jsonError("GPS verification indicates that the shop is outside Ghana. Choose a shop location in Ghana or continue without optional GPS.", 403);
        }
        if (code === "SELLER_GPS_REGION_UNRESOLVED") return jsonError("We could not reliably identify the GPS region. Check your device location and try again.", 503);
        return jsonError("The location verification service is temporarily unavailable. Your application was not submitted; please try again later.", 503);
      }
    }
    const normalizedRegion = normalizeSellerRegion(sellerDetails.region);
    if (!sellerDetails.townCity.trim() || !GHANA_SELLER_REGIONS.some((allowed) => normalizeSellerRegion(allowed) === normalizedRegion)) {
      return jsonError("Enter a town or city and one of Ghana’s 16 regions for your shop location.");
    }
    if (verifiedShopGps && normalizeSellerRegion(sellerDetails.region) !== normalizeSellerRegion(verifiedShopGps.region)) {
      return jsonError("The selected shop region does not match the optional GPS reading. Correct the region or recapture GPS at the physical shop.", 403);
    }
    if (verifyIdentityNow && !sellerConsent) return jsonError("Consent to Ghana Card text verification is required when you choose to verify now.");
    if (!ageEligibilityConsent) return jsonError("Only applicants aged 21 or older are eligible. Confirm your age eligibility before submitting.");
    if (verifyIdentityNow) {
      if (!(identityFiles.ghanaCardFront instanceof File) || !(identityFiles.ghanaCardBack instanceof File) || !(identityFiles.passportPhoto instanceof File)) {
        return jsonError("Upload the front and back of your Ghana Card and a passport-size photo to request identity verification.");
      }
      try {
        const identityMatch = await verifyGhanaCardNameAndDob(identityFiles.ghanaCardFront, firstName, surname, dateOfBirth);
        if (!identityMatch.nameMatch) {
          return jsonError("The name read from your Ghana Card does not match your registration name. Check and correct your first name and surname to match the card, then resubmit. If your name is genuinely recorded differently, contact Kejetia Online Mall Support for help.", 422);
        }
        if (!identityMatch.dateOfBirthMatch) {
          return jsonError("The date of birth read from your Ghana Card does not match the date you entered. Correct your date of birth to match the card, then resubmit. If you believe the card was read incorrectly, upload a clearer image or contact Kejetia Online Mall Support.", 422);
        }
        ghanaCardAiVerification = { nameMatch: true, dateOfBirthMatch: true, provider: "gemini", model: identityMatch.model, verifiedAt: new Date() };
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "GHANA_CARD_AI_NOT_CONFIGURED") {
          return jsonError("AI Ghana Card verification is not configured. You can complete registration and verify later, or contact support.", 503);
        }
        if (code === "GHANA_CARD_AI_UNREADABLE" || code === "GHANA_CARD_IMAGE_INVALID") {
          return jsonError("We couldn't read your Ghana Card clearly, so your application has not been submitted. Please re-upload a sharp, well-lit photo of the entire front of the card with no glare or cropped edges. If the error continues, check that your name and date of birth are entered exactly as printed, then contact Kejetia Online Mall Support for help.", 422);
        }
        if (code === "GHANA_CARD_AI_QUOTA") {
          return jsonError("Ghana Card checking is temporarily busy. Your application has not been submitted. Please try uploading the card again later; if this keeps happening, contact Kejetia Online Mall Support.", 503);
        }
        return jsonError("We couldn't complete Ghana Card checking because of a temporary service error. Your application has not been submitted. Please try again; if it happens again, contact Kejetia Online Mall Support and tell them 'Ghana Card verification error' so they can help you correct it.", 503);
      }
    }
    if (!form) return jsonError("Seller registration form data is required.");
    if (!emailVerificationChallengeId || !emailVerificationToken) return jsonError("Verify your email address before submitting your seller registration.");
    if (!phoneVerificationChallengeId || !phoneVerificationToken) return jsonError("Verify your mobile number before submitting your seller registration.");
    if (ownershipType === "company" && businessDocumentFiles.length === 0) {
      return jsonError("Company accounts must upload a business registration document.");
    }
  }
  const userId = new ObjectId();
  const passwordHash = await hashPassword(password);
  const uploadedKeys: string[] = [];
  let storageClient: S3Client | null = null;

  try {
    let identityDocumentKeys: Record<string, string> = {};
    const businessDocumentKeys: string[] = [];
    if (wantsSeller && (verifyIdentityNow || businessDocumentFiles.length > 0)) {
      const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
      const endpoint = process.env.R2_ENDPOINT;
      const accessKeyId = process.env.R2_ACCESS_KEY_ID;
      const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
      if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
        return jsonError("Secure seller document storage is not configured. Please contact support before submitting seller registration.", 503);
      }
      storageClient = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
      if (verifyIdentityNow) {
        const front = await uploadSellerDocument(storageClient, bucket, userId, identityFiles.ghanaCardFront as File, "ghana-card-front");
        uploadedKeys.push(front);
        const back = await uploadSellerDocument(storageClient, bucket, userId, identityFiles.ghanaCardBack as File, "ghana-card-back");
        uploadedKeys.push(back);
        const photo = await uploadSellerDocument(storageClient, bucket, userId, identityFiles.passportPhoto as File, "passport-photo");
        uploadedKeys.push(photo);
        identityDocumentKeys = { ghanaCardFrontKey: front, ghanaCardBackKey: back, passportPhotoKey: photo };
      }
      for (const file of businessDocumentFiles) {
        const key = await uploadSellerDocument(storageClient, bucket, userId, file, "business-document", true);
        uploadedKeys.push(key);
        businessDocumentKeys.push(key);
      }
    }

    try {
      await db.collection("users").insertOne({
      _id: userId,
      firstName,
      surname,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      ...(googleSubject ? { googleSubject } : {}),
      passwordHash,
      role: wantsSeller ? "seller" : "buyer",
      sellerStatus: wantsSeller ? "pending" : "not_seller",
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(wantsSeller ? { businessType, ownershipType, ...(companyName ? { companyName } : {}), phoneVerifiedAt: now } : {}),
      verified: true,
      emailVerificationRequired: false,
      emailVerifiedAt: now,
      ...(phoneVerificationRecord ? { phoneVerifiedAt: now } : {}),
      legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: wantsSeller ? "seller" : "buyer", ...(wantsSeller ? { ageEligibilityMinimum: 21, ageEligibilityConfirmed: true } : {}) },
      createdAt: now,
      updatedAt: now
      });
    } catch (error) {
      // The preflight duplicate check improves the user message, while these
      // unique indexes are the final authority when concurrent signups race.
      const duplicateKey = Boolean(
        error && typeof error === "object" &&
        "code" in error && (error as { code?: unknown }).code === 11000
      );
      if (duplicateKey) {
        return clearGoogleSignupCookie(jsonError(
          "An account already exists with that email address or phone number. Sign in instead of creating a duplicate account.",
          409
        ));
      }
      throw error;
    }

    if (wantsSeller) {
      await db.collection("seller_profiles").insertOne({
        userId,
        legalFirstName: firstName,
        legalSurname: surname,
        dateOfBirth,
        ...(verifyIdentityNow ? { ghanaCardNumber, identityVerificationStatus: "pending_review" } : { identityVerificationStatus: "not_started" }),
        phone,
        phoneVerifiedAt: now,
        ...sellerDetails,
        ...(verifiedShopGps ? { shopGps: { latitude: verifiedShopGps.latitude, longitude: verifiedShopGps.longitude, accuracy: verifiedShopGps.accuracy, placeName: verifiedShopGps.placeName, verifiedRegion: verifiedShopGps.region, verifiedAt: now } } : {}),
        ...(normalizedStoreName ? { storeNameNormalized: normalizedStoreName } : {}),
        businessType,
        ...identityDocumentKeys,
        ...(ghanaCardAiVerification ? {
          ghanaCardAiVerification: {
            ...ghanaCardAiVerification,
            cardFrontKey: identityDocumentKeys.ghanaCardFrontKey,
            applicantDetailsFingerprint: createGhanaCardApplicantDetailsFingerprint(userId.toString(), firstName, surname, dateOfBirth),
          }
        } : {}),
        businessDocumentKeys,
        consentGivenAt: now,
        ageEligibilityConfirmedAt: now,
        status: "pending",
        createdAt: now,
        updatedAt: now
      });
    }

    if (wantsSeller && payoutMethod !== "later") {
      const payoutAccountNumber = payoutMethod === "mobile_money"
        ? (normalizeGhanaMobilePhone(payoutAccountNumberInput) || payoutAccountNumberInput.replace(/[\s()-]/g, ""))
        : payoutAccountNumberInput.replace(/\s/g, "");
      const userIdString = userId.toString();
      const encryptedDetails = encryptSellerPayoutDetails({
        accountHolderName: payoutAccountHolderName,
        accountNumber: payoutAccountNumber,
        ...(payoutMethod === "bank" ? { bankName: payoutBankName } : {})
      }, userIdString);
      await db.collection("seller_payout_accounts").createIndex({ userId: 1 }, { unique: true, name: "uniq_seller_payout_account_user" });
      await db.collection("seller_payout_accounts").updateOne(
        { userId },
        { $set: {
          userId,
          method: payoutMethod,
          provider: payoutMethod === "bank" ? "Bank transfer" : payoutProvider,
          ...(payoutMethod === "bank" ? { bankCode: payoutBankCode } : { bankCode: "" }),
          accountNumberLast4: payoutAccountNumber.slice(-4),
          encryptedDetails,
          status: "pending_verification",
          updatedAt: now
        }, $setOnInsert: { createdAt: now } },
        { upsert: true }
      );
      await db.collection("seller_payout_account_events").insertOne({
        action: "seller_payout_account_saved_during_registration", userId, actorId: userId,
        method: payoutMethod, provider: payoutMethod === "bank" ? "Bank transfer" : payoutProvider,
        ...(payoutMethod === "bank" ? { bankCode: payoutBankCode } : {}),
        accountNumberLast4: payoutAccountNumber.slice(-4), status: "pending_verification", createdAt: now
      });
    }

    {
      if (phoneVerificationRecord) {
        let tokenHash: string;
        try {
          tokenHash = hashSellerPhoneToken(phoneVerificationToken);
        } catch {
          throw new Error("Mobile verification could not be completed. Request a new code.");
        }
        const consumedPhoneChallenge = await db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges").deleteOne({
          _id: phoneVerificationChallengeId,
          phone,
          email,
          userId: { $exists: false },
          verifiedAt: { $type: "date" },
          verificationTokenHash: tokenHash,
          expiresAt: { $gt: new Date() }
        });
        if (consumedPhoneChallenge.deletedCount !== 1) throw new Error("Mobile verification expired. Request a new code and submit again.");
      }
      if (!googleSubject) {
        const consumedEmailChallenge = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").deleteOne({
          _id: emailVerificationChallengeId,
          email,
          userId: { $exists: false },
          verifiedAt: { $type: "date" },
          verificationTokenHash: emailVerificationTokenHash,
          expiresAt: { $gt: new Date() }
        });
        if (consumedEmailChallenge.deletedCount !== 1) throw new Error("Email verification expired. Request a new code and submit again.");
      }
    }

    if (wantsSeller && email) {
      try {
        await sendVendorRegistrationConfirmationEmail(email, firstName, sellerDetails.storeName || (firstName + " " + surname));
      } catch {
        // Keep the successful registration if the notification provider is temporarily unavailable.
        console.error("Seller confirmation email delivery failed.");
      }
      await createSession(userId);
      return clearGoogleSignupCookie(NextResponse.json({
        user: { _id: userId.toString(), firstName, surname, email, phone: phone || null, role: "seller", sellerStatus: "pending", businessType },
        message: "Your shop profile has been created and submitted for seller review."
      }, { status: 201, headers: { "Cache-Control": "no-store" } }));
    }

    await createSession(userId);
    if (email && !wantsSeller) {
      try {
        await sendAccountWelcomeEmail(email, firstName, "customer", "Your account is ready. You can sign in and start shopping.");
      } catch {
        console.error("Customer welcome email delivery failed.");
      }
    }
    return clearGoogleSignupCookie(NextResponse.json({
      user: { _id: userId.toString(), firstName, surname, email, phone, role: wantsSeller ? "seller" : "buyer", sellerStatus: wantsSeller ? "pending" : "not_seller", businessType: wantsSeller ? businessType : null },
      message: wantsSeller ? "Seller account created. Your complete application is securely submitted and awaiting review." : "Account created."
    }, { status: 201, headers: { "Cache-Control": "no-store" } }));
  } catch (error) {
    const shopNameConflict = isSellerStoreNameDuplicateError(error);
    const duplicateKey = Boolean(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === 11000);
    await db.collection("seller_profiles").deleteOne({ userId });
    await db.collection("seller_payout_accounts").deleteOne({ userId }).catch(() => undefined);
    await db.collection("seller_payout_account_events").deleteMany({ userId, action: "seller_payout_account_saved_during_registration" }).catch(() => undefined);
    await db.collection("users").deleteOne({ _id: userId });
    if (email) await db.collection("email_verification_codes").deleteOne({ email, userId });
    if (storageClient) {
      const bucket = process.env.R2_PRIVATE_BUCKET_NAME!;
      await Promise.all(uploadedKeys.map((Key) => storageClient!.send(new DeleteObjectCommand({ Bucket: bucket, Key })).catch(() => undefined)));
    }
    if (shopNameConflict) return clearGoogleSignupCookie(jsonError("This shop name is already taken. Please choose another name.", 409));
    if (duplicateKey) return clearGoogleSignupCookie(jsonError("This registration conflicts with an existing record. Check your details and try again, or contact support.", 409));
    return jsonError(error instanceof Error ? error.message : "Unable to complete registration. Please try again.", 500);
  } finally {
    storageClient?.destroy();
  }
}
