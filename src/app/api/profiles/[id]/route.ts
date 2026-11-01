import { NextResponse } from "next/server";
import { ObjectId, type Document } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const db = await getDatabase();
  const visibilityFilter = { disabledAt: { $in: [null, false] }, deactivatedAt: { $exists: false }, "settings.profileVisibility": { $ne: false } };
  const projection = { firstName: 1, surname: 1, legalFirstName: 1, legalSurname: 1, lastName: 1, username: 1, profilePhotoUrl: 1, role: 1, sellerStatus: 1, businessType: 1, createdAt: 1 };
  let user: Document | null = null;

  if (ObjectId.isValid(id)) {
    user = await db.collection("users").findOne({ _id: new ObjectId(id), ...visibilityFilter }, { projection });
  } else {
    const slugify = (value: unknown) => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const candidates = await db.collection("users").find(visibilityFilter, { projection }).limit(5000).toArray();
    const matches = candidates.filter(candidate => {
      const name = [candidate.firstName || candidate.legalFirstName, candidate.surname || candidate.legalSurname || candidate.lastName].filter(Boolean).join(" ");
      const username = typeof candidate.username === "string" ? candidate.username.replace(/^@/, "") : "";
      return slugify(username || name) === slugify(decodeURIComponent(id));
    });
    if (matches.length === 1) user = matches[0];
    else if (matches.length > 1) return NextResponse.json({ error: "This profile link is ambiguous. Ask the member to share their unique username link." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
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
