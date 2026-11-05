import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import {
  ImageProcessingError,
  MAX_IMAGE_UPLOAD_BYTES,
  normalizeImageBuffer,
  normalizeImageDataUrl
} from "@/lib/image-processing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function previewDataUrl(buffer: Buffer, contentType: string) {
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to prepare a profile photo." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Choose a photo smaller than 15 MB." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a photo and try again." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "A photo file is required." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Choose a photo smaller than 15 MB." }, { status: 413 });
  }

  try {
    const normalized = await normalizeImageBuffer(Buffer.from(await file.arrayBuffer()), "profile");
    return NextResponse.json({
      profilePhoto: previewDataUrl(normalized.buffer, normalized.contentType),
      width: normalized.width,
      height: normalized.height,
      format: normalized.extension
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
    return NextResponse.json({
      error: tooLarge
        ? "Choose a photo smaller than 15 MB."
        : "This photo could not be decoded. Choose a readable photo format; supported image formats are converted automatically to a square JPEG."
    }, { status: tooLarge ? 413 : 415, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    return NextResponse.json({ error: "The prepared profile photo is too large. Prepare it again and retry." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }

  const parsedBody = await readJsonObjectLimited(request, 1_000_000);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "The prepared profile photo is too large. Prepare it again and retry." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Prepare a valid profile photo before saving." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const photo = typeof body.profilePhoto === "string" ? body.profilePhoto : "";
  if (!photo) return NextResponse.json({ error: "Prepare a valid profile photo before saving." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (photo.length > 900_000) {
    return NextResponse.json({ error: "Photo is too large after processing. Choose a smaller image." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }

  let normalized;
  try {
    normalized = await normalizeImageDataUrl(photo, "profile");
  } catch (error) {
    const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
    return NextResponse.json({
      error: tooLarge ? "Photo is too large after processing." : "The profile photo data could not be decoded as a valid image."
    }, { status: tooLarge ? 413 : 400, headers: { "Cache-Control": "no-store" } });
  }

  const savedPhoto = previewDataUrl(normalized.buffer, normalized.contentType);
  const db = await getDatabase();
  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { profilePhotoUrl: savedPhoto, profilePhotoUpdatedAt: new Date(), updatedAt: new Date() } }
  );
  return NextResponse.json({
    user: { firstName: user.firstName, surname: user.surname, email: user.email || null, phone: user.phone || null, role: user.role, sellerStatus: user.sellerStatus || "not_seller", profilePhotoUrl: savedPhoto }
  }, { headers: { "Cache-Control": "no-store" } });
}
