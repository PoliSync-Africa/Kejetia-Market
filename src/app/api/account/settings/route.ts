import { NextResponse } from "next/server";
import { getCurrentUser, verifyPassword, destroySession } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const allowed = ["orderUpdates", "promotions", "sellerUpdates", "wishlistAlerts", "profileVisibility", "personalizedRecommendations", "language", "currency", "reducedMotion", "displayMode", "textScale", "highContrast", "screenReader", "largeTargets", "pauseAutoplay"] as const;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your account." }, { status: 401, headers: NO_STORE });
  const raw = await request.text();
  if (raw.length > 4096) return NextResponse.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE }); }
  const action = body.action;
  const password = typeof body.password === "string" ? body.password : "";
  if (action !== "deactivate" && action !== "delete") return NextResponse.json({ error: "Unsupported account action." }, { status: 400, headers: NO_STORE });
  if (!password || password.length > 1024) return NextResponse.json({ error: "Enter your current password to confirm." }, { status: 400, headers: NO_STORE });
  if (action === "delete" && body.confirmation !== "DELETE MY ACCOUNT") return NextResponse.json({ error: "Type DELETE MY ACCOUNT to confirm." }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  const account = await db.collection("users").findOne({ _id: user._id }, { projection: { passwordHash: 1 } });
  if (!account || typeof account.passwordHash !== "string" || !(await verifyPassword(password, account.passwordHash))) return NextResponse.json({ error: "Your password is incorrect." }, { status: 403, headers: NO_STORE });
  const now = new Date();
  let scheduledDeletionAt: Date | undefined;
  if (action === "delete") {
    scheduledDeletionAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    await db.collection("users").updateOne({ _id: user._id }, { $set: { deletionRequestedAt: now, scheduledDeletionAt, deactivatedAt: now, disabledAt: true, disabledByAccountDeletion: true, updatedAt: now } });
    await db.collection("account_lifecycle_events").insertOne({ userId: user._id, action: "deletion_requested", createdAt: now, scheduledDeletionAt });
  } else {
    await db.collection("users").updateOne({ _id: user._id }, { $set: { deactivatedAt: now, updatedAt: now } });
    await db.collection("account_lifecycle_events").insertOne({ userId: user._id, action: "deactivated", createdAt: now });
  }
  await db.collection("sessions").deleteMany({ userId: user._id });
  await destroySession();
  return NextResponse.json({ ok: true, action, scheduledDeletionAt: scheduledDeletionAt?.toISOString(), message: action === "delete" ? "Your account is deactivated and deletion is scheduled in 30 days. Signing in during this period cancels the request. Some transaction records may be retained where legally required." : "Your account is deactivated. Sign in again to reactivate it." }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update settings." }, { status: 401, headers: NO_STORE });
  const raw = await request.text();
  if (raw.length > 8192) return NextResponse.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid settings payload." }, { status: 400, headers: NO_STORE });
  }
  const updates: Record<string, boolean | string | number> = {};
  for (const key of allowed) {
    if (!(key in body)) continue;
    const value = body[key];
    if (["language", "currency", "displayMode"].includes(key)) {
      const permitted = key === "language" ? ["en", "tw", "fr"] : key === "currency" ? ["GHS"] : ["light", "dark", "system"];
      if (typeof value !== "string" || !permitted.includes(value)) return NextResponse.json({ error: "Invalid preference value." }, { status: 400 });
    } else if (key === "textScale") {
      if (typeof value !== "number" || !Number.isInteger(value) || value < 80 || value > 150 || value % 10 !== 0) return NextResponse.json({ error: "Text size must be between 80 and 150 in increments of 10." }, { status: 400 });
    } else if (typeof value !== "boolean") return NextResponse.json({ error: "Settings switches must be true or false." }, { status: 400 });
    updates[key] = value;
  }
  if (!Object.keys(updates).length) return NextResponse.json({ error: "No supported settings were provided." }, { status: 400 });
  const set: Record<string, unknown> = { updatedAt: new Date() };
  for (const [key, value] of Object.entries(updates)) set[`settings.${key}`] = value;
  const db = await getDatabase();
  await db.collection("users").updateOne({ _id: user._id }, { $set: set });
  const result = await db.collection("users").findOne({ _id: user._id }, { projection: { passwordHash: 0, password: 0 } });
  return NextResponse.json({ settings: result?.settings || {} }, { headers: NO_STORE });
}
