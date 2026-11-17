import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { isWebPushConfigured, normalizePushEndpoint, validatePushKeys } from "@/lib/web-push";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  if (!isWebPushConfigured() || !publicKey) {
    return NextResponse.json({ enabled: false, configured: false }, { headers: { "Cache-Control": "no-store" } });
  }
  const db = await getDatabase();
  const subscriptions = await db.collection("push_subscriptions").find({ userId: user._id }).limit(20).toArray();
  return NextResponse.json({ enabled: subscriptions.length > 0, configured: true, publicKey }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!isWebPushConfigured()) return NextResponse.json({ error: "Push notifications are not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid subscription payload." }, { status: 400 });
  const endpoint = normalizePushEndpoint(parsed.value.endpoint);
  const keys = validatePushKeys(parsed.value.keys);
  if (!endpoint || !keys) return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });

  const now = new Date();
  const db = await getDatabase();
  const subscriptions = db.collection("push_subscriptions");
  await subscriptions.createIndex({ userId: 1, endpoint: 1 }, { unique: true, name: "push_subscriptions_user_endpoint" });
  await subscriptions.createIndex({ userId: 1, updatedAt: -1 }, { name: "push_subscriptions_user_updated" });
  await subscriptions.updateOne(
    { userId: user._id, endpoint },
    { $set: { keys, expirationTime: null, updatedAt: now }, $setOnInsert: { userId: user._id, endpoint, createdAt: now } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || typeof parsed.value.endpoint !== "string") {
    return NextResponse.json({ error: "Provide the push subscription endpoint to remove." }, { status: 400 });
  }
  const endpoint = normalizePushEndpoint(parsed.value.endpoint);
  if (!endpoint) return NextResponse.json({ error: "Invalid push subscription endpoint." }, { status: 400 });
  const db = await getDatabase();
  const result = await db.collection("push_subscriptions").deleteOne({ userId: user._id, endpoint });\nimport { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { isWebPushConfigured, normalizePushEndpoint, validatePushKeys } from "@/lib/web-push";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  if (!isWebPushConfigured() || !publicKey) {
    return NextResponse.json({ enabled: false, configured: false }, { headers: { "Cache-Control": "no-store" } });
  }
  const db = await getDatabase();
  const subscriptions = await db.collection("push_subscriptions").find({ userId: user._id }).limit(20).toArray();
  return NextResponse.json({ enabled: subscriptions.length > 0, configured: true, publicKey }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!isWebPushConfigured()) return NextResponse.json({ error: "Push notifications are not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid subscription payload." }, { status: 400 });
  const endpoint = normalizePushEndpoint(parsed.value.endpoint);
  const keys = validatePushKeys(parsed.value.keys);
  if (!endpoint || !keys) return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });

  const now = new Date();
  const db = await getDatabase();
  const subscriptions = db.collection("push_subscriptions");
  await subscriptions.createIndex({ userId: 1, endpoint: 1 }, { unique: true, name: "push_subscriptions_user_endpoint" });
  await subscriptions.createIndex({ userId: 1, updatedAt: -1 }, { name: "push_subscriptions_user_updated" });
  await subscriptions.updateOne(
    { userId: user._id, endpoint },
    { $set: { keys, expirationTime: null, updatedAt: now }, $setOnInsert: { userId: user._id, endpoint, createdAt: now } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || typeof parsed.value.endpoint !== "string") {
    return NextResponse.json({ error: "Provide the push subscription endpoint to remove." }, { status: 400 });
  }
  const endpoint = normalizePushEndpoint(parsed.value.endpoint);
  if (!endpoint) return NextResponse.json({ error: "Invalid push subscription endpoint." }, { status: 400 });
  const db = await getDatabase();
  const result = await db.collection("push_subscriptions").deleteOne({
    userId: user._id,
    endpoint,
    endpointHash: pushSubscriptionFingerprint(endpoint)
  });
  // Support rows created before endpointHash was added, while still scoping deletion to this user.
  const fallback = result.deletedCount ? 0 : (await db.collection("push_subscriptions").deleteOne({ userId: user._id, endpoint })).deletedCount;
  return NextResponse.json({ ok: true, removed: result.deletedCount + fallback }, { headers: { "Cache-Control": "no-store" } });
}
