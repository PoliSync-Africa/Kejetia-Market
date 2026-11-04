import { createHash, randomUUID } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import type { ObjectId } from "mongodb";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";
import { cleanEmail, cleanPhone, createSession, hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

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

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return jsonError("Account service is not configured.", 503);

  const isMultipart = request.headers.get("content-type")?.toLowerCase().includes("multipart/form-data") === true;
  let body: Record<string, unknown> | null = null;
  const sellerFiles: Record<string, File | null> = { cardFront: null, cardBack: null, passportPhoto: null };
  if (isMultipart) {
    try {
      const form = await request.formData();
      body = {};
      for (const [key, value] of form.entries()) {
        if (value instanceof File) {
          if (key in sellerFiles) sellerFiles[key] = value;
        } else body[key] = value;
      }
    } catch { return jsonError("Invalid registration form. Please check the fields and try again."); }
  } else {
    const parsed = await request.json().catch(() => null);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  }
  if (!body) return jsonError("Invalid request.");

  const requestedAccountType = body.accountType === "seller" ? "seller" : body.accountType === "buyer" || body.accountType === undefined ? "buyer" : null;
  if (!requestedAccountType || (requestedAccountType === "seller" && !isMultipart) || (requestedAccountType === "buyer" && isMultipart)) {
    return jsonError("Choose Buyer or Seller and use the matching registration form.", 400);
  }

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const email = cleanEmail(body.email);
  const phone = cleanPhone(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const dateOfBirth = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  const legalConsent = body.legalConsent === true || body.legalConsent === "true";
  const legalVersion = typeof body.legalVersion === "string" ? body.legalVersion.trim() : "";

  if (!firstName || !surname) return jsonError("First name and surname are required.");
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

  if (age < 18) {
    return jsonError("A parent or legal guardian must complete the required consent process before a person under 18 can create an account. Please contact Kejetia Market support for guidance.", 403);
  }
  if (!legalConsent || legalVersion !== "2026-10-27") {
    return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  }
  if (!email && !phone) return jsonError("Provide an email address or phone number.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonError("Enter a valid email address.");
  if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) return jsonError("Enter a valid phone number, including the country code when needed.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");

  const seller = requestedAccountType === "seller" ? {
    ghanaCardNumber: typeof body.ghanaCardNumber === "string" ? body.ghanaCardNumber.trim().toUpperCase() : "",
    ghanaPostGpsAddress: typeof body.ghanaPostGpsAddress === "string" ? body.ghanaPostGpsAddress.trim().toUpperCase().slice(0, 30) : "",
    townCity: typeof body.townCity === "string" ? body.townCity.trim().slice(0, 100) : "",
    shopLocation: typeof body.shopLocation === "string" ? body.shopLocation.trim().slice(0, 200) : "",
    storeName: typeof body.storeName === "string" ? body.storeName.trim().slice(0, 100) : "",
    description: typeof body.description === "string" ? body.description.trim().slice(0, 1000) : "",
    region: typeof body.region === "string" ? body.region.trim() : "",
    businessType: typeof body.businessType === "string" ? body.businessType.trim().toLowerCase() : "",
    businessCertificateNumber: typeof body.businessCertificateNumber === "string" ? body.businessCertificateNumber.trim().slice(0, 100) : "",
    consent: body.sellerConsent === true || body.sellerConsent === "true",
  } : null;
  const allowedRegions = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  if (seller) {
    if (!phone) return jsonError("A phone number is required for seller verification.");
    if (!seller.consent) return jsonError("Consent to seller identity and contact verification is required.");
    if (!/^GHA-[0-9]{9}-[0-9]$/.test(seller.ghanaCardNumber)) return jsonError("Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X.");
    if (!seller.ghanaPostGpsAddress || !seller.townCity || !seller.shopLocation || !seller.storeName || !seller.description || !allowedRegions.includes(seller.region) || !allowedBusinessTypes.includes(seller.businessType)) {
      return jsonError("Complete all required identity, contact and store fields, and choose one of Ghana’s 16 regions.");
    }
    if (!sellerFiles.cardFront || !sellerFiles.cardBack || !sellerFiles.passportPhoto) {
      return jsonError("Upload the front and back of your Ghana Card and a passport-size photo.");
    }
    for (const file of Object.values(sellerFiles)) {
      if (!file || file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) return jsonError("Each identity image must be no larger than 15 MB.", 413);
    }
  }

  const db = await getDatabase();
  const signupIdentifier = email || phone;
  const identifierKey = createHash("sha256").update(`signup-identifier:${signupIdentifier}`).digest("hex");
  const forwardedIp = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipKey = forwardedIp ? createHash("sha256").update(`signup-ip:${forwardedIp}`).digest("hex") : "";
  const identifierAllowed = await consumeSignupAttempt(db, identifierKey, 3, now);
  const ipAllowed = ipKey ? await consumeSignupAttempt(db, ipKey, 15, now) : true;
  if (!identifierAllowed || !ipAllowed) {
    return jsonError("Too many account creation attempts. Please wait one hour before trying again.", 429);
  }

  const duplicate = await db.collection("users").findOne({
    $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
  });
  if (duplicate) return jsonError("An account already exists with those details.", 409);

  const passwordHash = await hashPassword(password);
  const userIdRef: { value: ObjectId | null } = { value: null };
  const uploadedKeys: string[] = [];
  const identityDocumentKeys: Record<string, string> = {};
  let storageClient: S3Client | null = null;
  try {
    if (seller) {
      const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
      const endpoint = process.env.R2_ENDPOINT;
      const accessKeyId = process.env.R2_ACCESS_KEY_ID;
      const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
      if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
        return jsonError("Private identity-document storage is not configured. Seller registration is temporarily unavailable; please contact support.", 503);
      }
      storageClient = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
      for (const [kind, file] of Object.entries(sellerFiles)) {
        if (!file) throw new Error("SELLER_DOCUMENT_MISSING");
        const source = Buffer.from(await file.arrayBuffer());
        let normalized;
        try { normalized = await normalizeImageBuffer(source, "document"); }
        catch (error) {
          const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
          throw new Error(tooLarge ? "SELLER_DOCUMENT_TOO_LARGE" : "SELLER_DOCUMENT_INVALID");
        }
        const key = "seller-verification/pending/" + randomUUID() + "." + normalized.extension;
        await storageClient.send(new PutObjectCommand({
          Bucket: bucket, Key: key, Body: normalized.buffer, ContentType: normalized.contentType,
          Metadata: { documentType: kind, originalName: file.name.replace(/[^\x20-\x7E]/g, "_").slice(0, 100), sourceFormat: normalized.sourceFormat },
        }));
        uploadedKeys.push(key);
        identityDocumentKeys[kind] = key;
      }
    }

    const client = await getMongoClient();
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        const users = db.collection("users");
        const result = await users.insertOne({
          firstName, surname, ...(email ? { email } : {}), ...(phone ? { phone } : {}), passwordHash, dateOfBirth,
          ageCategory: "adult", role: seller ? "seller" : "buyer", sellerStatus: seller ? "pending" : "not_seller",
          businessType: seller?.businessType || undefined, verified: false,
          legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: requestedAccountType },
          createdAt: now, updatedAt: now,
        }, { session });
        userIdRef.value = result.insertedId;
        if (seller) {
          await db.collection("seller_profiles").insertOne({
            userId: userIdRef.value!, legalFirstName: firstName, legalSurname: surname, dateOfBirth, ghanaCardNumber: seller.ghanaCardNumber,
            phone, ghanaPostGpsAddress: seller.ghanaPostGpsAddress, townCity: seller.townCity, shopLocation: seller.shopLocation,
            storeName: seller.storeName, description: seller.description, country: "Ghana", region: seller.region,
            businessType: seller.businessType, businessCertificateNumber: seller.businessCertificateNumber,
            businessDocumentKeys: [], identityDocumentKeys: uploadedKeys, identityDocuments: identityDocumentKeys, consentGivenAt: now,
            submittedAt: now, status: "pending", createdAt: now, updatedAt: now,
          }, { session });
        }
      });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (storageClient && process.env.R2_PRIVATE_BUCKET_NAME) {
      await Promise.all(uploadedKeys.map(key => storageClient!.send(new DeleteObjectCommand({ Bucket: process.env.R2_PRIVATE_BUCKET_NAME!, Key: key })).catch(() => undefined)));
    }
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return jsonError("An account already exists with those details.", 409);
    if (error instanceof Error && error.message === "SELLER_DOCUMENT_TOO_LARGE") return jsonError("Each identity image must be no larger than 15 MB.", 413);
    if (error instanceof Error && error.message === "SELLER_DOCUMENT_INVALID") return jsonError("Upload readable JPEG, PNG or WebP identity images.", 415);
    console.error("Account creation failed:", error instanceof Error ? error.message : "unknown error");
    return jsonError(seller ? "Seller account and application could not be safely created. Please try again." : "Account could not be created. Please try again.", 500);
  } finally {
    storageClient?.destroy();
  }

  // TypeScript cannot track assignments made inside the transaction callback.
  const createdUserId = userIdRef.value as ObjectId | null;
  if (!createdUserId) {
    return jsonError("Account creation could not be confirmed. Please try again or contact support before registering again.", 500);
  }
  try {
    await createSession(createdUserId);
  } catch (error) {
    console.error("Account created but session creation failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({
      requiresSignIn: true,
      message: "Your account was created, but we could not sign you in automatically. Please sign in using the account details you just created; do not register again.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    user: { id: createdUserId.toString(), firstName, surname, email: email || null, phone: phone || null, role: seller ? "seller" : "buyer", sellerStatus: seller ? "pending" : "not_seller", businessType: seller?.businessType || null },
    intendedAccountType: requestedAccountType,
    message: seller ? "Seller account created and application submitted for review. Selling access will unlock after Super Admin approval." : "Buyer account created.",
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
