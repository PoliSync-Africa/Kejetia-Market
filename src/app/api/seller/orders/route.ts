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

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  }

  const searchParams = new URL(request.url).searchParams;
  const rawPage = searchParams.get("page");
  const rawPageSize = searchParams.get("pageSize");
  const page = rawPage === null ? 1 : Number(rawPage);
  const pageSize = rawPageSize === null ? DEFAULT_PAGE_SIZE : Number(rawPageSize);

  if (!Number.isSafeInteger(page) || page < 1) {
    return NextResponse.json({ error: "Page must be a positive whole number." }, { status: 400 });
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: `Page size must be between 1 and ${MAX_PAGE_SIZE}.` }, { status: 400 });
  }

  const sellerId = user._id.toString();
  const db = await getDatabase();
  const filter = {
    "items.sellerId": { $in: [sellerId, user._id instanceof ObjectId ? user._id : new ObjectId(sellerId)] },
    status: { $in: ["processing", "paid", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] }
  };
  const [totalItems, orders] = await Promise.all([
    db.collection("orders").countDocuments(filter),
    db.collection("orders")
      .find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray() as Promise<SellerOrder[]>
  ]);

  const totalPages = Math.ceil(totalItems / pageSize);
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

  return NextResponse.json({
    items,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
      hasNextPage: page < totalPages
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
