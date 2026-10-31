import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

type SellerOrderItem = { sellerId?: string };
type SellerFinancialSplit = { sellerId?: string; [key: string]: unknown };
type SellerOrder = {
  _id: unknown;
  items?: SellerOrderItem[];
  financial?: {
    sellerSplits?: SellerFinancialSplit[];
    [key: string]: unknown;
  };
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
    const { financial, ...orderFields } = order;
    const ownSellerSplit = financial?.sellerSplits?.filter((split) => split.sellerId === sellerId) ?? [];

    return {
      ...orderFields,
      ...(financial ? { financial: { sellerSplits: ownSellerSplit } } : {}),
      items: (order.items ?? []).filter((item) => item.sellerId === sellerId)
    };
  });

  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
