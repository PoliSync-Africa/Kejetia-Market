import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

type SellerOrderItem = { sellerId?: string };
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
      "items.sellerId": sellerId,
      status: { $in: ["processing", "paid", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] }
    })
    .sort({ updatedAt: -1 })
    .limit(100)
    .toArray() as SellerOrder[];

  const items = orders.map((order) => {
    const { financial: _financial, buyerId: _buyerId, payment: orderPayment, ...sellerOrder } = order;
    const paymentStatus = (orderPayment as { status?: string } | undefined)?.status;
    return {
      ...sellerOrder,
      // Do not expose other sellers' payout splits or provider transaction references.
      payment: paymentStatus ? { status: paymentStatus } : undefined,
      items: (order.items ?? []).filter((item) => item.sellerId === sellerId)
    };
  });

  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
