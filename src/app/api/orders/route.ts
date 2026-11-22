import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const searchParams = new URL(request.url).searchParams;
  const rawPage = searchParams.get("page");
  const rawPageSize = searchParams.get("pageSize");
  const page = rawPage === null ? 1 : Number(rawPage);
  const pageSize = rawPageSize === null ? DEFAULT_PAGE_SIZE : Number(rawPageSize);
  const statusFilter = searchParams.get("filter") || "all";
  const query = (searchParams.get("q") || "").trim().slice(0, 120);

  if (!Number.isSafeInteger(page) || page < 1) {
    return NextResponse.json({ error: "Page must be a positive whole number." }, { status: 400 });
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Page size must be between 1 and 100." }, { status: 400 });
  }
  if (!["all", "active", "pending_payment", "handed_to_driver", "delivered", "cancelled"].includes(statusFilter)) {
    return NextResponse.json({ error: "Invalid order filter." }, { status: 400 });
  }

  const db = await getDatabase();
  const baseFilter: Record<string, unknown> = { buyerId: user._id };
  if (query) {
    const expression = new RegExp(escapeRegex(query), "i");
    const searchConditions: Record<string, unknown>[] = [
      { "items.name": expression },
      { "payment.reference": expression },
      { "deliveryTracking.senderName": expression },
      { "deliveryTracking.vehicle": expression },
      { "shipping.city": expression },
      { "shipping.region": expression },
      { status: expression }
    ];
    if (ObjectId.isValid(query)) searchConditions.push({ _id: new ObjectId(query) });
    baseFilter.$or = searchConditions;
  }

  const inTransit = {
    $or: [
      { "deliveryTracking.status": { $in: ["handed_to_driver", "partially_fulfilled", "shipped"] } },
      { status: { $in: ["handed_to_driver", "partially_fulfilled", "shipped"] } }
    ]
  };
  const delivered = {
    $or: [
      { "deliveryTracking.status": "delivered" },
      { status: "delivered" }
    ]
  };
  const filterConditions: Record<string, Record<string, unknown>> = {
    all: {},
    active: { status: { $nin: ["delivered", "cancelled", "refunded"] } },
    pending_payment: { status: "pending_payment", "payment.status": { $ne: "paid" } },
    handed_to_driver: inTransit,
    delivered,
    cancelled: { status: "cancelled" }
  };
  const withStatus = (condition: Record<string, unknown>) =>
    Object.keys(condition).length ? { $and: [baseFilter, condition] } : baseFilter;

  const countFilters = ["all", "active", "pending_payment", "handed_to_driver", "delivered", "cancelled"] as const;
  const [totalItems, counts, orders] = await Promise.all([
    db.collection("orders").countDocuments(withStatus(filterConditions[statusFilter])),
    Promise.all(countFilters.map(async (key) => [
      key,
      await db.collection("orders").countDocuments(withStatus(filterConditions[key]))
    ] as const)),
    db.collection("orders")
      .find(withStatus(filterConditions[statusFilter]))
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray()
  ]);

  // Return only buyer-facing order fields. Order documents also contain
  // internal settlement, payout, and reconciliation metadata that this page
  // does not need and should not expose through the general order-history API.
  const buyerOrders = orders.map((order) => ({
    _id: order._id,
    subtotal: order.subtotal,
    platformFee: order.platformFee,
    deliveryFee: order.deliveryFee,
    total: order.total,
    currency: order.currency,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: Array.isArray(order.items) ? order.items.map((item: Record<string, unknown>) => ({
      name: item.name,
      quantity: item.quantity,
      image: item.image,
      unitPrice: item.unitPrice,
      sellerName: item.sellerName
    })) : [],
    payment: order.payment ? {
      status: order.payment.status,
      provider: order.payment.provider,
      reference: order.payment.reference
    } : undefined,
    shipping: order.shipping ? {
      fullName: order.shipping.fullName,
      phone: order.shipping.phone,
      addressLine1: order.shipping.addressLine1,
      addressLine2: order.shipping.addressLine2,
      city: order.shipping.city,
      region: order.shipping.region,
      country: order.shipping.country
    } : undefined,
    deliveryHistory: Array.isArray(order.deliveryHistory) ? order.deliveryHistory.map((event: Record<string, unknown>) => ({
      event: event.event,
      status: event.status,
      sellerName: event.sellerName,
      note: event.note,
      createdAt: event.createdAt
    })) : [],
    reviews: order.reviews ? {
      seller: order.reviews.seller,
      platform: order.reviews.platform
    } : undefined,
    deliveryTracking: order.deliveryTracking ? {
      status: order.deliveryTracking.status,
      senderName: order.deliveryTracking.senderName,
      senderPhone: order.deliveryTracking.senderPhone,
      vehicle: order.deliveryTracking.vehicle,
      deliveryTime: order.deliveryTracking.deliveryTime,
      from: order.deliveryTracking.from,
      to: order.deliveryTracking.to,
      note: order.deliveryTracking.note,
      updatedAt: order.deliveryTracking.updatedAt
    } : undefined,
    dispute: order.dispute ? {
      status: order.dispute.status,
      reason: order.dispute.reason,
      openedAt: order.dispute.openedAt
    } : undefined,
    disputeStatus: order.disputeStatus
  }));

  const totalPages = Math.ceil(totalItems / pageSize);
  return NextResponse.json({
    items: buyerOrders,
    counts: Object.fromEntries(counts),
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
// Open marketplace policy: new buyer orders are arranged directly between
// buyers and sellers. Keep GET available for historical order records.
export async function POST() {
  return NextResponse.json({
    error: "Platform checkout is no longer available. Contact the seller directly from the product listing to arrange your purchase."
  }, {
    status: 410,
    headers: { "Cache-Control": "no-store" }
  });
}
