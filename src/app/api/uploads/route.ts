import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { ImageProcessingError, MAX_IMAGE_UPLOAD_BYTES, normalizeImageBuffer } from "@/lib/image-processing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UPLOAD_WINDOW_MS = 60 * 60 * 1000;
const PRODUCT_UPLOAD_LIMIT = 30;
const CAMPAIGN_UPLOAD_LIMIT = 10;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in before uploading images." }, { status: 401 });
  }

  const purposeHeader = request.headers.get("x-upload-purpose")?.trim() || "product";
  if (purposeHeader !== "product" && purposeHeader !== "campaign") {
    return NextResponse.json({ error: "Unsupported image upload purpose." }, { status: 400 });
  }
  const purpose = purposeHeader;
  if (purpose === "product") {
    let approvedSellingAccess = user.role === "seller" && user.sellerStatus === "approved";
    if (!approvedSellingAccess && user.role === "buyer" && user.sellerStatus === "approved") {
      const userId = user._id.toString();
      const profile = await (await getDatabase()).collection("seller_profiles").findOne({
        status: "approved",
        $or: [{ userId: user._id }, { userId }]
      }, { projection: { _id: 1 } });
      approvedSellingAccess = Boolean(profile);
    }
    if (!approvedSellingAccess) {
      return NextResponse.json({ error: "Enable personal selling on this account before uploading ad photos." }, { status: 403 });
    }
  }
  if (purpose === "campaign" && !canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Eligible buyer or seller access is required to upload campaign images." }, { status: 403 });
  }

  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const publicUrl = process.env.R2_PUBLIC_URL;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !endpoint || !publicUrl || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({
      error: "R2 storage is not fully configured. Add R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY to the Render environment."
    }, { status: 503 });
  }

  // Apply a per-account quota to every upload purpose. Product uploads were
  // previously unlimited, allowing an approved account to consume R2/storage CPU.
  const now = new Date();
  const cutoff = new Date(now.getTime() - UPLOAD_WINDOW_MS);
  const isCampaign = purpose === "campaign";
  const limit = isCampaign ? CAMPAIGN_UPLOAD_LIMIT : PRODUCT_UPLOAD_LIMIT;
  const quotaKey = `${purpose}:${user._id.toString()}`;
  const limits = (await getDatabase()).collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("upload_rate_limits");
  await limits.updateOne(
    { key: quotaKey },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
        expiresAt: new Date(now.getTime() + UPLOAD_WINDOW_MS)
      }
    }],
    { upsert: true }
  );
  const record = await limits.findOne({ key: quotaKey }, { projection: { count: 1 } });
  if (Number(record?.count || 0) > limit) {
    return NextResponse.json({
      error: isCampaign
        ? "Campaign image upload limit reached. Try again in an hour."
        : "Product image upload limit reached. Try again in an hour."
    }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "3600" }
    });
  }

  // Bound the complete multipart body before parsing it. Content-Length is optional
  // and cannot be trusted as the only protection against oversized request bodies.
  const maxRequestBodyBytes = MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024;
  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && (contentLength < 0 || contentLength > maxRequestBodyBytes)) {
    return NextResponse.json({ error: "Each source image must be 15 MB or smaller before automatic conversion." }, { status: 413 });
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return NextResponse.json({ error: "Select an image file and try again." }, { status: 400 });
  }
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxRequestBodyBytes) {
        await reader.cancel();
        return NextResponse.json({ error: "Each source image must be 15 MB or smaller before automatic conversion." }, { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    return NextResponse.json({ error: "Select an image file and try again." }, { status: 400 });
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let form: FormData;
  try {
    const boundedRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body
    });
    form = await boundedRequest.formData();
  } catch {
    return NextResponse.json({ error: "Select an image file and try again." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Image file is required." }, { status: 400 });
  // Preserve small animated GIF campaign creatives rather than flattening them.
  const gifSignature = file.type === "image/gif";
  if (gifSignature) {
    if (purpose !== "campaign") return NextResponse.json({ error: "Animated GIFs are supported for campaign creatives only." }, { status: 415 });
    if (file.size <= 0 || file.size > 3 * 1024 * 1024) return NextResponse.json({ error: "Animated campaign GIFs must be 3 MB or smaller." }, { status: 413 });
    const gifBuffer = Buffer.from(await file.arrayBuffer());
    const signature = gifBuffer.subarray(0, 6).toString("ascii");
    if (gifBuffer.length < 13 || (signature !== "GIF87a" && signature !== "GIF89a")) return NextResponse.json({ error: "This file is not a valid GIF image." }, { status: 415 });
    const key = `campaigns/${user._id.toString()}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.gif`;
    const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
    try {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: gifBuffer, ContentType: "image/gif", CacheControl: "public, max-age=31536000, immutable", Metadata: { uploadedBy: user._id.toString(), originalName: file.name.slice(0, 120), sourceFormat: "gif" } }));
      const base = publicUrl.replace(/\/+$/, "");
      return NextResponse.json({ url: `${base}/${key.split("/").map(encodeURIComponent).join("/")}`, key, format: "gif" }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Animated GIF upload failed. Check the R2 credentials and bucket permissions." }, { status: 502 });
    } finally { client.destroy(); }
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Each source image must be 15 MB or smaller before automatic conversion." }, { status: 413 });
  }
  let normalized;
  try {
    normalized = await normalizeImageBuffer(Buffer.from(await file.arrayBuffer()), purpose);
  } catch (error) {
    const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
    return NextResponse.json({
      error: tooLarge
        ? "Each source image must be 15 MB or smaller."
        : "This photo could not be converted. Try a readable raster image; supported input formats are automatically optimized to WebP."
    }, { status: tooLarge ? 413 : 415 });
  }

  const key = `${purpose === "campaign" ? "campaigns" : "products"}/${user._id.toString()}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${normalized.extension}`;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey }
  });

  try {
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: normalized.buffer,
      ContentType: normalized.contentType,
      CacheControl: "public, max-age=31536000, immutable",
      Metadata: { uploadedBy: user._id.toString(), originalName: file.name.slice(0, 120), sourceFormat: normalized.sourceFormat }
    }));
    const base = publicUrl.replace(/\/+$/, "");
    return NextResponse.json({ url: `${base}/${key.split("/").map(encodeURIComponent).join("/")}`, key, format: normalized.extension, width: normalized.width, height: normalized.height }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Image upload failed. Check the R2 credentials and bucket permissions." }, { status: 502 });
  } finally {
    client.destroy();
  }
}
