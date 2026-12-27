import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getDatabase } from "@/lib/mongodb";
import { normalizeAnalyticsPublicPath } from "@/lib/analytics-path-policy";
import { hashIdentifier } from "@/lib/marketplace-analytics";
import {
  ensureVendorListingMetricIndexes,
  makeListingDedupKey,
  normalizeListingMetricEvent,
  utcDayStart,
  type ListingMetricEvent,
} from "@/lib/vendor-listing-analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PRIVATE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (origin && expectedOrigin) {
    try {
      if (new URL(origin).origin !== new URL(expectedOrigin).origin) {
        return NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: PRIVATE_HEADERS });
      }
    } catch {
      return NextResponse.json({ error: "Analytics is not configured for this origin." }, { status: 403, headers: PRIVATE_HEADERS });
    }
  }

  let body: Record<string, unknown>;
  try {
    const length = Number(request.headers.get("content-length") || "0");
    if (length > 2048) return NextResponse.json({ error: "Event payload too large." }, { status: 413, headers: PRIVATE_HEADERS });
    const raw = await request.text();
    if (raw.length > 2048) return NextResponse.json({ error: "Event payload too large." }, { status: 413, headers: PRIVATE_HEADERS });
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Provide a valid listing analytics event." }, { status: 400, headers: PRIVATE_HEADERS });
  }

  if (body.consent !== true) {
    return NextResponse.json({ accepted: false, reason: "consent_required" }, { status: 202, headers: PRIVATE_HEADERS });
  }
  const counter = normalizeListingMetricEvent(body.event);
  if (!counter) return NextResponse.json({ error: "Unsupported listing event." }, { status: 400, headers: PRIVATE_HEADERS });

  const productId = typeof body.productId === "string" && /^[a-f0-9]{24}$/i.test(body.productId) ? body.productId.toLowerCase() : null;
  const visitorId = typeof body.visitorId === "string" && /^[a-zA-Z0-9_-]{16,80}$/.test(body.visitorId) ? body.visitorId : null;
  const normalizedPath = normalizeAnalyticsPublicPath(body.path);
  const rawPathParts = typeof body.path === "string" ? body.path.split("/").filter(Boolean) : [];
  const isPublicProductPath = Boolean(normalizedPath) && rawPathParts.length >= 2 && ["product", "products", "item"].includes(rawPathParts[0].toLowerCase());
  if (!productId || !visitorId || !normalizedPath || (body.event === "view" && !isPublicProductPath)) {
    return NextResponse.json({ accepted: false, reason: "invalid_or_private_listing_event" }, { status: 202, headers: PRIVATE_HEADERS });
  }

  const db = await getDatabase();
  const visitorKey = hashIdentifier(visitorId);
  const allowed = await consumeAuthRateLimit(db, "vendor-listing-analytics:" + visitorKey, 120, 15 * 60 * 1000);
  if (!allowed) {
    return NextResponse.json({ error: "Listing analytics rate limit exceeded." }, { status: 429, headers: { ...PRIVATE_HEADERS, "Retry-After": "900" } });
  }
  await ensureVendorListingMetricIndexes(db);

  const product = await db.collection("products").findOne(
    { _id: new ObjectId(productId), status: "active" },
    { projection: { _id: 1, sellerId: 1, slug: 1, sellerMode: 1 } },
  );
  const sellerId = product?.sellerId ? String(product.sellerId) : "";
  if (!product || !/^[a-f0-9]{24}$/i.test(sellerId)) {
    return NextResponse.json({ accepted: false, reason: "listing_not_eligible" }, { status: 202, headers: PRIVATE_HEADERS });
  }
  if (body.event === "view" && (typeof product.slug !== "string" || rawPathParts[1] !== product.slug)) {
    return NextResponse.json({ accepted: false, reason: "listing_path_mismatch" }, { status: 202, headers: PRIVATE_HEADERS });
  }
  const isPersonalListing = product.sellerMode === "personal" || product.sellerMode === "shop";
  const [seller, profile, personalOwner] = await Promise.all([
    db.collection("users").findOne(
      { _id: new ObjectId(sellerId), role: { $in: ["buyer", "seller"] }, sellerStatus: "approved" },
      { projection: { _id: 1 } },
    ),
    db.collection("seller_profiles").findOne(
      {
        $or: [{ userId: sellerId }, { userId: new ObjectId(sellerId) }],
        status: "approved",
        businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] },
      },
      { projection: { _id: 1, vendorSubscription: 1 } },
    ),
    db.collection("users").findOne({
      _id: new ObjectId(sellerId),
      $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }],
      sellerStatus: { $ne: "suspended" },
      disabledAt: null,
      suspendedAt: null,
      "accountGovernance.status": { $ne: "suspended" }
    }, { projection: { _id: 1 } }),
  ]);
  const subscription = profile?.vendorSubscription;
  const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
  const profileEligible = Boolean(
    profile &&
    periodEnd &&
    periodEnd > new Date() &&
    ["trial", "active"].includes(String(subscription?.status || "")),
  );
  const personalEligible = isPersonalListing && Boolean(personalOwner);
  if (!personalEligible && (!seller || !profileEligible)) {
    return NextResponse.json({ accepted: false, reason: "listing_not_eligible" }, { status: 202, headers: PRIVATE_HEADERS });
  }

  const event = body.event as ListingMetricEvent;
  const now = new Date();
  const eventKey = makeListingDedupKey(visitorKey, productId, event);
  try {
    await db.collection("vendor_listing_metric_dedup").insertOne({ eventKey, createdAt: now });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && Number(error.code) === 11000) {
      const cutoff = new Date(now.getTime() - 10 * 60 * 1000);
      const refreshed = await db.collection("vendor_listing_metric_dedup").updateOne(
        { eventKey, createdAt: { $lte: cutoff } },
        { $set: { createdAt: now } },
      );
      if (refreshed.modifiedCount !== 1) {
        return NextResponse.json({ accepted: true, deduplicated: true }, { status: 202, headers: PRIVATE_HEADERS });
      }
    } else {
      throw error;
    }
  }

  const day = utcDayStart(now);
  try {
    await db.collection("vendor_listing_daily_metrics").updateOne(
      { productId, day },
      {
        $setOnInsert: { sellerId, productId, day, views: 0, callClicks: 0, whatsappClicks: 0, messageClicks: 0 },
        $inc: { [counter]: 1 },
        $set: { updatedAt: now },
      },
      { upsert: true },
    );
  } catch (error) {
    await db.collection("vendor_listing_metric_dedup").deleteOne({ eventKey });
    throw error;
  }

  return NextResponse.json({ accepted: true }, { status: 202, headers: PRIVATE_HEADERS });
}
