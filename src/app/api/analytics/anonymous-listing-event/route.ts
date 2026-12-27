import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getDatabase } from "@/lib/mongodb";
import { normalizeAnalyticsPublicPath } from "@/lib/analytics-path-policy";
import { normalizeListingMetricEvent, utcDayStart } from "@/lib/vendor-listing-analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const PRIVATE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (origin && expectedOrigin) {
    try {
      if (new URL(origin).origin !== new URL(expectedOrigin).origin) return NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: PRIVATE_HEADERS });
    } catch { return NextResponse.json({ error: "Analytics origin is invalid." }, { status: 403, headers: PRIVATE_HEADERS }); }
  }
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return NextResponse.json({ error: "Event payload too large." }, { status: 413, headers: PRIVATE_HEADERS });
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Provide a valid anonymous listing event." }, { status: 400, headers: PRIVATE_HEADERS }); }
  if (body.anonymous !== true) return NextResponse.json({ accepted: false }, { status: 202, headers: PRIVATE_HEADERS });
  const event = normalizeListingMetricEvent(body.event);
  const productId = typeof body.productId === "string" && /^[a-f0-9]{24}$/i.test(body.productId) ? body.productId.toLowerCase() : null;
  const path = normalizeAnalyticsPublicPath(body.path);
  const segments = typeof body.path === "string" ? body.path.split("/").filter(Boolean) : [];
  if (!event || !productId || !path || (body.event === "view" && (segments.length < 2 || !["product", "products", "item"].includes(segments[0].toLowerCase())))) {
    return NextResponse.json({ accepted: false, reason: "invalid_or_private_listing_event" }, { status: 202, headers: PRIVATE_HEADERS });
  }
  const db = await getDatabase();
  const product = await db.collection("products").findOne({ _id: new ObjectId(productId), status: "active" }, { projection: { _id: 1, sellerId: 1, slug: 1, sellerMode: 1 } });
  const sellerId = product?.sellerId ? String(product.sellerId) : "";
  if (!product || !/^[a-f0-9]{24}$/i.test(sellerId) || (body.event === "view" && (typeof product.slug !== "string" || segments[1] !== product.slug))) {
    return NextResponse.json({ accepted: false, reason: "listing_not_eligible" }, { status: 202, headers: PRIVATE_HEADERS });
  }
  const isPersonalListing = product.sellerMode === "personal" || product.sellerMode === "shop";
  const [seller, profile, personalOwner] = await Promise.all([
    db.collection("users").findOne({ _id: new ObjectId(sellerId), role: { $in: ["buyer", "seller"] }, sellerStatus: "approved" }, { projection: { _id: 1 } }),
    db.collection("seller_profiles").findOne({ $or: [{ userId: sellerId }, { userId: new ObjectId(sellerId) }], status: "approved", businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] } }, { projection: { _id: 1, vendorSubscription: 1 } }),
    db.collection("users").findOne({ _id: new ObjectId(sellerId), $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }], sellerStatus: { $ne: "suspended" }, disabledAt: null, suspendedAt: null, "accountGovernance.status": { $ne: "suspended" } }, { projection: { _id: 1 } })
  ]);
  const subscription = profile?.vendorSubscription;
  const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
  const profileEligible = Boolean(profile && periodEnd && periodEnd > new Date() && ["trial", "active"].includes(String(subscription?.status || "")));
  if (!(isPersonalListing && personalOwner) && (!seller || !profileEligible)) return NextResponse.json({ accepted: false, reason: "listing_not_eligible" }, { status: 202, headers: PRIVATE_HEADERS });
  const day = utcDayStart(new Date());
  const bucket = [day.toISOString().slice(0, 10), productId, event].join(":");
  const allowed = await consumeAuthRateLimit(db, "anonymous-listing-analytics:" + bucket, 10000, 24 * 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ accepted: false, reason: "aggregate_limit_reached" }, { status: 202, headers: PRIVATE_HEADERS });
  const counter = event === "view" ? "views" : event === "call" ? "callClicks" : event === "whatsapp" ? "whatsappClicks" : "messageClicks";
  const now = new Date();
  await db.collection("vendor_listing_daily_metrics").updateOne(
    { productId, day },
    { $setOnInsert: { sellerId, productId, day, views: 0, callClicks: 0, whatsappClicks: 0, messageClicks: 0 }, $inc: { [counter]: 1 }, $set: { updatedAt: now } },
    { upsert: true }
  );
  return NextResponse.json({ accepted: true, anonymous: true }, { status: 202, headers: PRIVATE_HEADERS });
}
