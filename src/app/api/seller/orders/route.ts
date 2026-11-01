import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

type SellerOrderItem = { sellerId?: string | ObjectId };
type SellerOrder = {
  _id: unknown;
  items?: SellerOrderItem[];
  [key: string]: unknown;
};

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  }

  const sellerId = user._id.toString();
  const db = await getDatabase();
  const orders = await db.collection("orders")
    .find({
      "items.sellerId": { $in: [sellerId, user._id instanceof ObjectId ? user._id : new ObjectId(sellerId)] },
      status: { $in: ["processing", "paid", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] }
    })
    .sort({ updatedAt: -1 })
    .limit(100)
    .toArray() as SellerOrder[];

  const items = orders.map((order) => {
    const sellerDeliveryTracking = order.sellerDeliveryTracking &&
      typeof order.sellerDeliveryTracking === "object"
      ? { [sellerId]: (order.sellerDeliveryTracking as Record<string, unknown>)[sellerId] }
      : undefined;
    const deliveryHistory = Array.isArray(order.deliveryHistory)
      ? order.deliveryHistory.filter((event: { sellerId?: unknown }) => String(event?.sellerId ?? "") === sellerId)
      : [];

    return {
      ...order,
      items: (order.items ?? []).filter((item) => String(item.sellerId ?? "") === sellerId),
      ...(sellerDeliveryTracking ? { sellerDeliveryTracking } : { sellerDeliveryTracking: {} }),
      deliveryHistory
    };
  });

  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
