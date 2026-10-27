import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid order." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const type = body?.type;
  const rating = Number(body?.rating);
  if (type !== "seller" && type !== "platform") return NextResponse.json({ error: "Choose seller or platform rating." }, { status: 400 });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: "Rating must be between 1 and 5 stars." }, { status: 400 });
  const db = await getDatabase();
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
  return NextResponse.json({ ok: true, type, rating });
}
