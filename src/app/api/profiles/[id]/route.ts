import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Profile not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const user = await db.collection("users").findOne(
    { _id: new ObjectId(id), disabledAt: { $ne: true }, deactivatedAt: { $exists: false }, "settings.profileVisibility": { $ne: false } },
    { projection: { firstName: 1, surname: 1, profilePhotoUrl: 1, role: 1, sellerStatus: 1, businessType: 1, createdAt: 1 } }
  );
  if (!user) return NextResponse.json({ error: "This profile is unavailable or private." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const isSeller = user.role === "seller" || (typeof user.sellerStatus === "string" && user.sellerStatus !== "not_seller");
  return NextResponse.json({
    profile: {
      id: user._id.toString(),
      displayName: [user.firstName, user.surname].filter(Boolean).join(" ") || "Kejetia Market member",
      profilePhotoUrl: user.profilePhotoUrl || null,
      accountType: isSeller ? "seller" : "buyer",
      sellerStatus: isSeller ? user.sellerStatus || "pending" : null,
      businessType: isSeller ? user.businessType || null : null,
      joinedAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : null
    }
  }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
}
