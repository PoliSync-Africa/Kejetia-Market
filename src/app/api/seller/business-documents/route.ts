import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";
import { verifyGhanaCardNameAndDob } from "@/lib/seller-ghana-card-ai";
import { createGhanaCardApplicantDetailsFingerprint } from "@/lib/seller-ghana-card-normalization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MULTIPART_BODY_BYTES = MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024;

function hasPdfSignature(bytes: Buffer) {
  return bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
}

async function readBoundedRequestBody(request: Request, maxBytes: number): Promise<Buffer> {
  if (!request.body) throw new Error("missing_body");
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new RangeError("body_too_large");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, totalBytes);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !["buyer", "seller"].includes(user.role)) {
    return NextResponse.json({ error: "Sign in to upload business documents." }, { status: 403 });
  }

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BODY_BYTES) {
    return NextResponse.json({ error: "Each document or photo must be 15 MB or smaller." }, { status: 413 });
  }

  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({
      error: "Private document storage is not configured. Set R2_PRIVATE_BUCKET_NAME and the R2 credentials in Render before uploading business documents."
    }, { status: 503 });
  }

  let form: FormData;
  try {
    // Bound the stream before multipart parsing so missing or dishonest Content-Length
    // headers cannot cause unbounded request buffering in request.formData().
    const rawBody = await readBoundedRequestBody(request, MAX_MULTIPART_BODY_BYTES);
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    const boundedRequest = new Request(request.url, { method: "POST", headers, body: rawBody as unknown as BodyInit });
    form = await boundedRequest.formData();
  } catch (error) {
    if (error instanceof RangeError && error.message === "body_too_large") {
      return NextResponse.json({ error: "Each document or photo must be 15 MB or smaller." }, { status: 413 });
    }
    return NextResponse.json({ error: "Choose a document or photo and try again." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "A document or image file is required." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Each document or photo must be 15 MB or smaller." }, { status: 413 });
  }
  const requestedType = typeof form.get("documentType") === "string" ? String(form.get("documentType")) : "business-document";
  const submittedGhanaCardNumber = typeof form.get("ghanaCardNumber") === "string" ? String(form.get("ghanaCardNumber")).trim().toUpperCase() : "";
  if (requestedType === "ghana-card-front" && submittedGhanaCardNumber && !/^GHA-[0-9]{9}-[0-9]$/.test(submittedGhanaCardNumber)) {
    return NextResponse.json({ error: "Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X." }, { status: 400 });
  }
  const identityFieldByType: Record<string, "ghanaCardFrontKey" | "ghanaCardBackKey" | "passportPhotoKey"> = {
    "ghana-card-front": "ghanaCardFrontKey",
    "ghana-card-back": "ghanaCardBackKey",
    "passport-photo": "passportPhotoKey"
  };
  const isIdentityDocument = Boolean(identityFieldByType[requestedType]);
  if (requestedType !== "business-document" && !isIdentityDocument) {
    return NextResponse.json({ error: "Choose a valid seller document type." }, { status: 400 });
  }
  let ghanaCardAiModel = "";
  let ghanaCardApplicantDetailsFingerprint = "";
  if (requestedType === "ghana-card-front") {
    const applicantFirstName = typeof form.get("applicantFirstName") === "string" ? String(form.get("applicantFirstName")).trim() : "";
    const applicantSurname = typeof form.get("applicantSurname") === "string" ? String(form.get("applicantSurname")).trim() : "";
    const applicantDateOfBirth = typeof form.get("applicantDateOfBirth") === "string" ? String(form.get("applicantDateOfBirth")).trim() : "";
    const aiConsent = form.get("identityAiConsent") === "true";
    if (!applicantFirstName || !applicantSurname || !/^\d{4}-\d{2}-\d{2}$/.test(applicantDateOfBirth) || !aiConsent) {
      return NextResponse.json({ error: "Provide your name, date of birth and consent to AI Ghana Card text verification before uploading the card front." }, { status: 400 });
    }
    try {
      const match = await verifyGhanaCardNameAndDob(file, applicantFirstName, applicantSurname, applicantDateOfBirth);
      ghanaCardAiModel = match.model;
      ghanaCardApplicantDetailsFingerprint = createGhanaCardApplicantDetailsFingerprint(user._id.toString(), applicantFirstName, applicantSurname, applicantDateOfBirth);
      if (!match.nameMatch) {
        return NextResponse.json({ error: "The name read from your Ghana Card does not match your registration name. Check and correct your first name and surname to match the card, then re-upload the card front. If your name is genuinely recorded differently, contact Kejetia Online Mall Support for help." }, { status: 422 });
      }
      if (!match.dateOfBirthMatch) {
        return NextResponse.json({ error: "The date of birth read from your Ghana Card does not match the date you entered. Correct your date of birth to match the card, then re-upload the card front. If you believe the card was read incorrectly, upload a clearer image or contact Kejetia Online Mall Support." }, { status: 422 });
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "GHANA_CARD_AI_NOT_CONFIGURED") {
        return NextResponse.json({ error: "AI Ghana Card verification is not configured. Seller document upload is temporarily unavailable; please contact support." }, { status: 503 });
      }
      if (code === "GHANA_CARD_AI_UNREADABLE" || code === "GHANA_CARD_IMAGE_INVALID") {
        return NextResponse.json({ error: "We couldn't read your Ghana Card clearly. Please re-upload a sharp, well-lit photo of the entire front of the card with no glare or cropped edges. If the error continues, check that your name and date of birth are entered exactly as printed, then contact Kejetia Online Mall Support for help." }, { status: 422 });
      }
      if (code === "GHANA_CARD_AI_QUOTA") {
        return NextResponse.json({ error: "Ghana Card checking is temporarily busy. Your card has not been accepted. Please try uploading it again later; if this keeps happening, contact Kejetia Online Mall Support." }, { status: 503 });
      }
      return NextResponse.json({ error: "We couldn't complete Ghana Card checking because of a temporary service error. Your card has not been accepted. Please try again; if it happens again, contact Kejetia Online Mall Support and tell them 'Ghana Card verification error' so they can help you correct it." }, { status: 503 });
    }
  }

  const sourceBytes = Buffer.from(await file.arrayBuffer());
  let body: Buffer;
  let extension: string;
  let contentType: string;
  let sourceFormat: string;

  if (requestedType === "business-document" && hasPdfSignature(sourceBytes)) {
    body = sourceBytes;
    extension = "pdf";
    contentType = "application/pdf";
    sourceFormat = "pdf";
  } else {
    try {
      const normalized = await normalizeImageBuffer(sourceBytes, "document");
      body = normalized.buffer;
      extension = normalized.extension;
      contentType = normalized.contentType;
      sourceFormat = normalized.sourceFormat;
    } catch (error) {
      const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
      return NextResponse.json({
        error: tooLarge
          ? "Each source image must be 15 MB or smaller."
          : "Upload a readable photo or a valid PDF. Raster photo formats are automatically converted to WebP; PDF documents are kept as PDFs."
      }, { status: tooLarge ? 413 : 415 });
    }
  }

  const key = (isIdentityDocument ? "seller-verification/" : "business-documents/") + user._id.toString() + "/" + (isIdentityDocument ? requestedType : "business-document") + "-" + randomUUID() + "." + extension;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey }
  });

  let objectUploaded = false;
  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      // Convert Buffer<ArrayBufferLike> to a plain Uint8Array accepted by the Fetch BodyInit types.
      Body: new Uint8Array(body),
      ContentType: contentType,
      Metadata: { uploadedBy: user._id.toString(), originalName: file.name.slice(0, 120), sourceFormat }
    }));
    objectUploaded = true;
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    const profileUpdate = isIdentityDocument
      ? {
          $setOnInsert: { userId: user._id, createdAt: new Date() },
          $set: {
            [identityFieldByType[requestedType]]: key,
            ...(requestedType === "ghana-card-front" && submittedGhanaCardNumber ? {
              ghanaCardNumber: submittedGhanaCardNumber,
              identityVerificationStatus: "pending_review",
            } : {}),
            ...(requestedType === "ghana-card-front" ? {
              ghanaCardAiVerification: {
                nameMatch: true,
                dateOfBirthMatch: true,
                provider: "gemini",
                model: ghanaCardAiModel,
                cardFrontKey: key,
                applicantDetailsFingerprint: ghanaCardApplicantDetailsFingerprint,
                verifiedAt: new Date(),
              }
            } : {}),
            updatedAt: new Date()
          }
        }
      : { $setOnInsert: { userId: user._id, createdAt: new Date() }, $addToSet: { businessDocumentKeys: key }, $set: { updatedAt: new Date() } };
    await db.collection("seller_profiles").updateOne({ userId: user._id }, profileUpdate, { upsert: true });
    return NextResponse.json({ ok: true, key, format: extension, contentType }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    // If storage succeeded but MongoDB persistence failed, remove the unreferenced
    // object so a failed registration cannot leave orphaned identity documents.
    if (objectUploaded) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      } catch {
        console.error("Seller document rollback failed; manual private-storage cleanup may be required.");
      }
    }
    return NextResponse.json({ error: "Private document upload failed. Check the private R2 bucket, credentials, and database availability." }, { status: 502 });
  } finally {
    client.destroy();
  }
}
