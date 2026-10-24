import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const storeName = typeof body?.storeName === "string" ? body.storeName.trim().slice(0, 100) : "";
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 1000) : "";
  const country = typeof body?.country === "string" ? body.country.trim().slice(0, 80) : "";
  const region = typeof body?.region === "string" ? body.region.trim().slice(0, 80) : "";

  if (!storeName || !country) return NextResponse.json({ error: "Store name and country are required." }, { status: 400 });
  if (user.role === "super_admin" || user.role === "admin" || user.role === "staff") {
    return NextResponse.json({ error: "This account type does not need seller onboarding." }, { status: 400 });
  }

  const db = await getDatabase();
  await db.collection("seller_profiles").updateOne(
    { userId: user._id },
    {
      $set: {
        userId: user._id,
        storeName,
        description,
        country,
        region,
        status: "pending",
        updatedAt: new Date()
      },
      $setOnInsert: { createdAt: new Date() }
    },
    { upsert: true }
  );

  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { role: "seller", sellerStatus: "pending", updatedAt: new Date() } }
  );

  return NextResponse.json({ ok: true, status: "pending", message: "Seller application submitted for review." });
}
