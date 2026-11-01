import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const body = await request.json().catch(() => null);
  const photo = body && typeof body.profilePhoto === "string" ? body.profilePhoto : "";
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)) {
    return NextResponse.json({ error: "Upload a valid JPEG profile photo." }, { status: 400 });
  }
  if (photo.length > 900_000) {
    return NextResponse.json({ error: "Photo is too large after processing. Choose a smaller image." }, { status: 413 });
  }

  const encodedPhoto = photo.slice("data:image/jpeg;base64,".length);
  const photoBytes = Buffer.from(encodedPhoto, "base64");
  const hasValidJpegSignature =
    photoBytes.length >= 3 &&
    photoBytes[0] === 0xff &&
    photoBytes[1] === 0xd8 &&
    photoBytes[2] === 0xff;
  if (!hasValidJpegSignature || photoBytes.toString("base64") !== encodedPhoto) {
    return NextResponse.json({ error: "The profile photo contents are not a valid JPEG image." }, { status: 400 });
  }

  const db = await getDatabase();
  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { profilePhotoUrl: photo, profilePhotoUpdatedAt: new Date(), updatedAt: new Date() } }
  );
  return NextResponse.json({
    user: { firstName: user.firstName, surname: user.surname, email: user.email || null, phone: user.phone || null, role: user.role, sellerStatus: user.sellerStatus || "not_seller", profilePhotoUrl: photo }
  }, { headers: { "Cache-Control": "no-store" } });
}
