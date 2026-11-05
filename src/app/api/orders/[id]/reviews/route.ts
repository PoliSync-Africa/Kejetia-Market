import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { createHash } from "node:crypto";
import { createOrderNotification } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

const RATING_WINDOW_MS = 60 * 60 * 1000;
async function consumeRatingIpLimit(db: Awaited<ReturnType<typeof getDatabase>>, ip: string, now: Date) {
  const key = createHash("sha256").update("rating-ip:" + ip).digest("hex");
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("rating_rate_limits");
  const cutoff = new Date(now.getTime() - RATING_WINDOW_MS);
  await limits.updateOne({ key }, [{
    $set: {
      windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
      count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
      expiresAt: new Date(now.getTime() + RATING_WINDOW_MS)
    }
  }], { upsert: true });
  const record = await limits.findOne({ key }, { projection: { count: 1 } });
  return Number(record?.count || 0) <= 10;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid order." }, { status: 400 });
  const db = await getDatabase();
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim()).filter(Boolean) || [];
  const forwardedIp = request.headers.get("x-real-ip")?.trim() || forwardedFor[forwardedFor.length - 1] || "unknown";
  if (!(await consumeRatingIpLimit(db, forwardedIp, new Date()))) {
    return NextResponse.json({ error: "Too many ratings have been submitted from this network. Please try again in an hour." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  }
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const type = body?.type;
  const rating = Number(body?.rating);
  if (type !== "seller" && type !== "platform") return NextResponse.json({ error: "Choose seller or platform rating." }, { status: 400 });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: "Rating must be between 1 and 5 stars." }, { status: 400 });
  const orderId = new ObjectId(id);
  const order = await db.collection("orders").findOne({ _id: orderId, buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const sellerIds = [...new Set((Array.isArray(order.items) ? order.items : []).map((item: { sellerId?: unknown }) => item?.sellerId).filter((sellerId: unknown): sellerId is string => typeof sellerId === "string" && sellerId.length > 0))];
  const sellerDeliveryTracking = order.sellerDeliveryTracking && typeof order.sellerDeliveryTracking === "object"
    ? order.sellerDeliveryTracking as Record<string, { status?: string }>
    : {};
  const allSellerDeliveriesConfirmed = sellerIds.length <= 1 || sellerIds.every((sellerId) => sellerDeliveryTracking[sellerId]?.status === "delivered");
  if (order.status !== "delivered" || order.deliveryTracking?.status !== "delivered" || !allSellerDeliveriesConfirmed) return NextResponse.json({ error: "Ratings are available after all sellers have confirmed delivery." }, { status: 409 });
  const reviews = order.reviews && typeof order.reviews === "object" ? order.reviews as Record<string, unknown> : {};
  if (type === "platform" && !reviews.seller) return NextResponse.json({ error: "Please rate the seller first." }, { status: 409 });
  if (reviews[type]) return NextResponse.json({ error: `You have already rated the ${type} for this order.` }, { status: 409 });
  const review = { rating, comment: typeof body?.comment === "string" ? body.comment.trim().slice(0, 500) : "", createdAt: new Date(), buyerId: user._id };
  const saved = await db.collection("orders").updateOne({ _id: orderId, buyerId: user._id, status: "delivered", "deliveryTracking.status": "delivered", [`reviews.${type}`]: { $exists: false } }, { $set: { [`reviews.${type}`]: review, updatedAt: new Date() } });
  if (saved.modifiedCount !== 1) {
    return NextResponse.json({ error: `The ${type} rating was already submitted or the order is no longer eligible for review.` }, { status: 409 });
  }
  const orderKey = orderId.toString();
  const buyerName = [user.firstName, user.surname].filter((part) => typeof part === "string" && part.trim()).join(" ") || "A buyer";
  if (type === "seller") {
    for (const sellerId of sellerIds) {
      if (!ObjectId.isValid(sellerId)) continue;
      await createOrderNotification(db, {
        recipientId: new ObjectId(sellerId), orderId: orderKey,
        event: "seller_rating_received_" + sellerId,
        title: "You received a customer rating",
        message: buyerName + " rated your service " + rating + " out of 5 stars for order " + orderKey + (review.comment ? ". Comment: " + review.comment : ""),
        metadata: { kind: "rating", rating, ratingType: "seller" }
      });
    }
    await createOrderNotification(db, {
      recipientId: user._id, orderId: orderKey, event: "seller_rating_submitted_buyer",
      title: "Your seller rating was submitted",
      message: "Your " + rating + "-star seller rating for order " + orderKey + " has been saved.",
      metadata: { kind: "rating", rating, ratingType: "seller" }
    });
  } else {
    await createOrderNotification(db, {
      recipientId: user._id, orderId: orderKey, event: "platform_rating_submitted_buyer",
      title: "Your marketplace rating was submitted",
      message: "Your " + rating + "-star Kejetia Market rating for order " + orderKey + " has been saved.",
      metadata: { kind: "rating", rating, ratingType: "platform" }
    });
    const administrators = await db.collection("users").find(
      { role: "super_admin", disabledAt: { $exists: false }, emailVerificationRequired: { $ne: true } },
      { projection: { _id: 1 } }
    ).limit(10).toArray();
    for (const administrator of administrators) {
      await createOrderNotification(db, {
        recipientId: administrator._id, orderId: orderKey,
        event: "platform_rating_received_" + administrator._id.toString(),
        title: "New marketplace rating",
        message: "A buyer submitted a " + rating + "-star platform rating for order " + orderKey + ".",
        metadata: { kind: "rating", rating, ratingType: "platform" }
      });
    }
  }
  return NextResponse.json({ ok: true, type, rating });
}
