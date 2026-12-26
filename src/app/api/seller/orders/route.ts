import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

type SellerOrderItem = {
  sellerId?: string | ObjectId;
  name?: unknown;
  quantity?: unknown;
  unitPrice?: unknown;
  image?: unknown;
};

type SellerOrder = {
  _id: ObjectId;
  status?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  currency?: unknown;
  payment?: { status?: unknown };
  shipping?: Record<string, unknown>;
  items?: SellerOrderItem[];
  sellerDeliveryTracking?: Record<string, unknown>;
  deliveryHistory?: Array<Record<string, unknown>>;
};

export const dynamic = "force-dynamic";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "Order history is not available for this account." }, { status: 403 });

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
    const sellerItems = (order.items ?? [])
      .filter((item) => String(item.sellerId ?? "") === sellerId)
      .map((item) => ({
        name: typeof item.name === "string" ? item.name : "Product",
        quantity: Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : 0,
        ...(Number.isFinite(Number(item.unitPrice)) ? { unitPrice: Number(item.unitPrice) } : {}),
        ...(typeof item.image === "string" ? { image: item.image } : {})
      }));

    const rawTracking = order.sellerDeliveryTracking?.[sellerId];
    const sellerTracking = rawTracking && typeof rawTracking === "object"
      ? rawTracking as Record<string, unknown>
      : null;
    const sellerDeliveryTracking = sellerTracking
      ? {
          [sellerId]: {
            ...(typeof sellerTracking.status === "string" ? { status: sellerTracking.status } : {}),
            ...(typeof sellerTracking.senderName === "string" ? { senderName: sellerTracking.senderName } : {}),
            ...(typeof sellerTracking.senderPhone === "string" ? { senderPhone: sellerTracking.senderPhone } : {}),
            ...(typeof sellerTracking.vehicle === "string" ? { vehicle: sellerTracking.vehicle } : {}),
            ...(typeof sellerTracking.deliveryTime === "string" ? { deliveryTime: sellerTracking.deliveryTime } : {}),
            ...(typeof sellerTracking.from === "string" ? { from: sellerTracking.from } : {}),
            ...(typeof sellerTracking.to === "string" ? { to: sellerTracking.to } : {}),
            ...(typeof sellerTracking.note === "string" ? { note: sellerTracking.note } : {}),
            ...(sellerTracking.updatedAt ? { updatedAt: sellerTracking.updatedAt } : {})
          }
        }
      : {};

    const deliveryHistory = Array.isArray(order.deliveryHistory)
      ? order.deliveryHistory
          .filter((event) => String(event?.sellerId ?? "") === sellerId)
          .map((event) => ({
            ...(typeof event.event === "string" ? { event: event.event } : {}),
            ...(typeof event.status === "string" ? { status: event.status } : {}),
            ...(typeof event.note === "string" ? { note: event.note } : {}),
            ...(event.createdAt ? { createdAt: event.createdAt } : {})
          }))
      : [];

    // Build an explicit seller-facing response. Never spread the full order
    // document: buyer identity/address is disclosed only as the minimum shipping
    // information needed by this order's seller, and only after verified payment.
    // Payment/provider data and cross-seller finance allocations remain private.
    return {
      _id: order._id.toString(),
      status: typeof order.status === "string" ? order.status : "",
      createdAt: order.createdAt ?? null,
      updatedAt: order.updatedAt ?? null,
      currency: typeof order.currency === "string" ? order.currency : "GHS",
      items: sellerItems,
      ...(order.payment?.status === "paid" && order.shipping && typeof order.shipping === "object"
        ? {
            shipping: {
              ...(typeof order.shipping.fullName === "string" ? { fullName: order.shipping.fullName.slice(0, 120) } : {}),
              ...(typeof order.shipping.phone === "string" ? { phone: order.shipping.phone.slice(0, 40) } : {}),
              ...(typeof order.shipping.addressLine1 === "string" ? { addressLine1: order.shipping.addressLine1.slice(0, 200) } : {}),
              ...(typeof order.shipping.addressLine2 === "string" ? { addressLine2: order.shipping.addressLine2.slice(0, 200) } : {}),
              ...(typeof order.shipping.city === "string" ? { city: order.shipping.city.slice(0, 80) } : {}),
              ...(typeof order.shipping.region === "string" ? { region: order.shipping.region.slice(0, 80) } : {}),
              ...(typeof order.shipping.country === "string" ? { country: order.shipping.country.slice(0, 80) } : {})
            }
          }
        : {}),
      sellerDeliveryTracking,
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
