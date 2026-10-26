import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const allowed = ["orderUpdates", "promotions", "sellerUpdates", "wishlistAlerts", "profileVisibility", "personalizedRecommendations", "language", "currency", "reducedMotion"] as const;

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update settings." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
  const updates: Record<string, boolean | string> = {};
  for (const key of allowed) {
    if (!(key in body)) continue;
    const value = body[key];
    if (["language", "currency"].includes(key)) {
      const permitted = key === "language" ? ["en", "tw", "fr"] : ["GHS", "USD", "NGN", "KES", "ZAR"];
      if (typeof value !== "string" || !permitted.includes(value)) return NextResponse.json({ error: "Invalid preference value." }, { status: 400 });
    } else if (typeof value !== "boolean") {
      return NextResponse.json({ error: "Settings switches must be true or false." }, { status: 400 });
    }
    updates[key] = value;
  }
  if (!Object.keys(updates).length) return NextResponse.json({ error: "No supported settings were provided." }, { status: 400 });
  const set: Record<string, unknown> = { updatedAt: new Date() };
  for (const [key, value] of Object.entries(updates)) set[`settings.${key}`] = value;
  const db = await getDatabase();
  await db.collection("users").updateOne({ _id: user._id }, { $set: set });
  const result = await db.collection("users").findOne({ _id: user._id }, { projection: { passwordHash: 0, password: 0 } });
  return NextResponse.json({ settings: result?.settings || {} }, { headers: { "Cache-Control": "no-store" } });
}
