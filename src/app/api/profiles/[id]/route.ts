import { NextResponse } from "next/server";
import { ObjectId, type Document } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const visibilityFilter = {
  disabledAt: { $in: [null, false] },
  deactivatedAt: { $exists: false },
  "settings.profileVisibility": { $ne: false },
};

const publicProjection = {
  username: 1,
  profilePhotoUrl: 1,
  role: 1,
  businessType: 1,
  businessVerified: 1,
  sellerStatus: 1,
  createdAt: 1,
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await context.params;
  const id = typeof rawId === "string" ? rawId.trim().slice(0, 100) : "";
  if (!id) return NextResponse.json({ error: "This profile is unavailable or private." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  let user: Document | null = null;

  if (ObjectId.isValid(id)) {
    user = await db.collection("users").findOne(
      { _id: new ObjectId(id), ...visibilityFilter },
      { projection: publicProjection },
    );
  } else {
    // Resolve public profile links by username only. Never scan thousands of user documents
    // or match a URL slug against legal/real names.
    const username = id.replace(/^@/, "");
    if (!username || !/^[a-zA-Z0-9._-]{1,50}$/.test(username)) {
      return NextResponse.json({ error: "This profile is unavailable or private." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    user = await db.collection("users").findOne(
      { username: { $regex: `^${escapeRegex(username)}$`, $options: "i" }, ...visibilityFilter },
      { projection: publicProjection },
    );
  }

  if (!user) return NextResponse.json({ error: "This profile is unavailable or private." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const isSeller = user.role === "seller";
  const safeUsername = typeof user.username === "string" && user.username.trim()
    ? `@${user.username.trim().replace(/^@/, "")}`
    : "Kejetia Market member";

  return NextResponse.json({
    profile: {
      id: user._id.toString(),
      displayName: safeUsername,
      username: typeof user.username === "string" ? user.username.replace(/^@/, "") : null,
      profilePhotoUrl: user.profilePhotoUrl || null,
      accountType: isSeller ? "seller" : "buyer",
      businessType: isSeller ? user.businessType || null : null,
      businessVerified: isSeller && user.sellerStatus === "approved" && user.businessVerified === true,
      joinedAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : null,
    },
  }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
}
