import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { cleanEmail, cleanPhone, createSession, hashPassword } from "@/lib/auth";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LEGAL_VERSION = "2026-10-27";
const GHANA_REGIONS = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
const BUSINESS_TYPES = ["retail", "wholesale", "suppliers", "manufacturers"] as const;

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function textValue(value: FormDataEntryValue | null | unknown) {
  return typeof value === "string" ? value.trim() : "";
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

  const isMultipart = request.headers.get("content-type")?.toLowerCase().includes("multipart/form-data") === true;
  let body: Record<string, unknown>;
  let form: FormData | null = null;
  if (isMultipart) {
    try {
      form = await request.formData();
      body = Object.fromEntries(Array.from(form.entries()).filter(([, value]) => typeof value === "string"));
    } catch {
      return jsonError("Invalid registration form.");
    }
  } else {
    const parsed = await request.json().catch(() => null);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return jsonError("Invalid request.");
    body = parsed as Record<string, unknown>;
  }

  const firstName = textValue(body.firstName).slice(0, 60);
  const surname = textValue(body.surname).slice(0, 60);
  const email = cleanEmail(body.email);
  const phone = cleanPhone(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const wantsSeller = body.accountType === "seller";
  const businessType = textValue(body.businessType).toLowerCase();
  const dateOfBirth = textValue(body.dateOfBirth);
  const ghanaCardNumber = textValue(body.ghanaCardNumber).toUpperCase();
  const sellerConsent = body.sellerConsent === true || body.sellerConsent === "true";
  const legalConsent = body.legalConsent === true || body.legalConsent === "true";
  const legalVersion = textValue(body.legalVersion);

  if (!firstName || !surname) return jsonError("First name and surname are required.");
  if (!legalConsent || legalVersion !== LEGAL_VERSION) return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  if (!email && !phone) return jsonError("Provide an email address or phone number.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");

  const sellerDetails = {
    ghanaPostGpsAddress: textValue(body.ghanaPostGpsAddress).toUpperCase().slice(0, 30),
    shopLocation: textValue(body.shopLocation).slice(0, 200),
    townCity: textValue(body.townCity).slice(0, 100),
    storeName: textValue(body.storeName).slice(0, 100),
    description: textValue(body.description).slice(0, 1000),
    country: textValue(body.country || "Ghana").slice(0, 80),
    region: textValue(body.region).slice(0, 80),
    businessCertificateNumber: textValue(body.businessCertificateNumber).slice(0, 100)
  };

  const identityFiles = form ? {
    ghanaCardFront: form.get("ghanaCardFront"),
    ghanaCardBack: form.get("ghanaCardBack"),
    passportPhoto: form.get("passportPhoto")
  } : { ghanaCardFront: null, ghanaCardBack: null, passportPhoto: null };

  if (wantsSeller) {
    if (!BUSINESS_TYPES.includes(businessType as (typeof BUSINESS_TYPES)[number])) return jsonError("Choose a valid business type.");
    if (!/^GHA-[0-9]{9}-[0-9]$/.test(ghanaCardNumber)) return jsonError("Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X.");
    const birth = new Date(dateOfBirth);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(birth.getTime()) || birth.toISOString().slice(0, 10) !== dateOfBirth) return jsonError("Enter a valid date of birth.");
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    if (birth >= today || age < 18) return jsonError("Seller accounts are available to adults aged 18 or older.");
    if (!phone) return jsonError("A phone number is required for seller verification.");
    if (!sellerDetails.ghanaPostGpsAddress || !sellerDetails.shopLocation || !sellerDetails.townCity || !sellerDetails.storeName || !sellerDetails.country || !GHANA_REGIONS.includes(sellerDetails.region)) {
      return jsonError("Complete your GhanaPostGPS address, shop address, town or city, store name and region.");
    }
    if (!sellerConsent) return jsonError("Consent to seller identity verification is required.");
    if (!(identityFiles.ghanaCardFront instanceof File) || !(identityFiles.ghanaCardBack instanceof File) || !(identityFiles.passportPhoto instanceof File)) {
      return jsonError("Upload the front and back of your Ghana Card and a passport-size photo to complete seller registration.");
    }
    if (!form) return jsonError("Seller registration must include the required identity documents.");
  }

  const db = await getDatabase();
  const duplicate = await db.collection("users").findOne({
    $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])]
  });
  if (duplicate) return jsonError("An account already exists with those details.", 409);

  const now = new Date();
  const userId = new ObjectId();
  const passwordHash = await hashPassword(password);
  const uploadedKeys: string[] = [];
  let storageClient: S3Client | null = null;

  try {
    let identityDocumentKeys: Record<string, string> = {};
    const businessDocumentKeys: string[] = [];
    if (wantsSeller) {
      const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
      const endpoint = process.env.R2_ENDPOINT;
      const accessKeyId = process.env.R2_ACCESS_KEY_ID;
      const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
      if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
        return jsonError("Secure seller document storage is not configured. Please contact support before submitting seller registration.", 503);
      }
      storageClient = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
      const front = await uploadSellerDocument(storageClient, bucket, userId, identityFiles.ghanaCardFront as File, "ghana-card-front");
      uploadedKeys.push(front);
      const back = await uploadSellerDocument(storageClient, bucket, userId, identityFiles.ghanaCardBack as File, "ghana-card-back");
      uploadedKeys.push(back);
      const photo = await uploadSellerDocument(storageClient, bucket, userId, identityFiles.passportPhoto as File, "passport-photo");
      uploadedKeys.push(photo);
      identityDocumentKeys = { ghanaCardFrontKey: front, ghanaCardBackKey: back, passportPhotoKey: photo };

      const optionalBusinessFiles = (form?.getAll("businessDocuments") || []).filter((value): value is File => value instanceof File && value.size > 0).slice(0, 5);
      for (const file of optionalBusinessFiles) {
        const key = await uploadSellerDocument(storageClient, bucket, userId, file, "business-document", true);
        uploadedKeys.push(key);
        businessDocumentKeys.push(key);
      }
    }

    await db.collection("users").insertOne({
      _id: userId,
      firstName,
      surname,
      email: email || undefined,
      phone: phone || undefined,
      passwordHash,
      role: wantsSeller ? "seller" : "buyer",
      sellerStatus: wantsSeller ? "pending" : "not_seller",
      ...(wantsSeller ? { businessType } : {}),
      verified: false,
      legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: wantsSeller ? "seller" : "buyer" },
      createdAt: now,
      updatedAt: now
    });

    if (wantsSeller) {
      await db.collection("seller_profiles").insertOne({
        userId,
        legalFirstName: firstName,
        legalSurname: surname,
        dateOfBirth,
        ghanaCardNumber,
        phone,
        ...sellerDetails,
        businessType,
        ...identityDocumentKeys,
        businessDocumentKeys,
        consentGivenAt: now,
        status: "pending",
        createdAt: now,
        updatedAt: now
      });
    }

    await createSession(userId);
    return NextResponse.json({
      user: { _id: userId.toString(), firstName, surname, email: email || null, phone: phone || null, role: wantsSeller ? "seller" : "buyer", sellerStatus: wantsSeller ? "pending" : "not_seller", businessType: wantsSeller ? businessType : null },
      message: wantsSeller ? "Seller account created. Your complete application is securely submitted and awaiting review." : "Account created."
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await db.collection("seller_profiles").deleteOne({ userId });
    await db.collection("users").deleteOne({ _id: userId });
    if (storageClient) {
      const bucket = process.env.R2_PRIVATE_BUCKET_NAME!;
      await Promise.all(uploadedKeys.map((Key) => storageClient!.send(new DeleteObjectCommand({ Bucket: bucket, Key })).catch(() => undefined)));
    }
    return jsonError(error instanceof Error ? error.message : "Unable to complete registration. Please try again.", 500);
  } finally {
    storageClient?.destroy();
  }
}
