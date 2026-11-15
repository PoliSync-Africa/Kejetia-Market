import { NextResponse } from "next/server";
import { ObjectId, type Document } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 50;
const ACTIVE_ORDER_STATES = ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"];
const DELIVERY_STATES = ["pending_delivery", "handed_to_driver", "delivered", "partially_fulfilled", "shipped", "out_for_delivery"];
const ADVANCED_DELIVERY_STATES = ["handed_to_driver", "delivered", "partially_fulfilled", "shipped", "out_for_delivery"];
const ACTIVE_DISPUTE_STATES = ["open", "pending", "under_review", "escalated"];
const STATUS_FILTERS = ["all", "not_recorded", "pending_delivery", "in_transit", "delivered", "needs_review"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

type TrackingFields = {
  status?: unknown;
  senderName?: unknown;
  senderPhone?: unknown;
  vehicle?: unknown;
  deliveryTime?: unknown;
  from?: unknown;
  to?: unknown;
  note?: unknown;
  updatedAt?: unknown;
  updatedBy?: unknown;
};
type OrderItem = {
  sellerId?: string | ObjectId;
  sellerName?: unknown;
  name?: unknown;
  quantity?: unknown;
};
type DeliveryEvent = TrackingFields & {
  event?: unknown;
  createdAt?: unknown;
  sellerId?: string | ObjectId;
  sellerName?: unknown;
};
type RawOrder = Document & {
  _id: ObjectId;
  status?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  payment?: { status?: unknown; reference?: unknown };
  items?: OrderItem[];
  shipping?: Document;
  deliveryTracking?: TrackingFields;
  sellerDeliveryTracking?: Record<string, TrackingFields>;
  deliveryHistory?: DeliveryEvent[];
  dispute?: { status?: unknown } | unknown;
  disputeStatus?: unknown;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sellerTrackingWithStatus(statuses: string[]): Document {
  return {
    $expr: {
      $gt: [
        {
          $size: {
            $filter: {
              input: { $objectToArray: { $ifNull: ["$sellerDeliveryTracking", {}] } },
              as: "sellerEntry",
              cond: { $in: ["$$sellerEntry.v.status", statuses] }
            }
          }
        },
        0
      ]
    }
  };
}

function sellerTrackingWithoutKnownStatus(): Document {
  return {
    $expr: {
      $eq: [
        {
          $size: {
            $filter: {
              input: { $objectToArray: { $ifNull: ["$sellerDeliveryTracking", {}] } },
              as: "sellerEntry",
              cond: { $in: ["$$sellerEntry.v.status", DELIVERY_STATES] }
            }
          }
        },
        0
      ]
    }
  };
}

function andFilters(...filters: Array<Document | null | undefined>): Document {
  const present = filters.filter((filter): filter is Document => Boolean(filter));
  if (!present.length) return {};
  if (present.length === 1) return present[0];
  return { $and: present };
}

const BASE_FILTER: Document = {
  $or: [
    { status: { $in: ACTIVE_ORDER_STATES } },
    { "deliveryTracking.status": { $exists: true } },
    { sellerDeliveryTracking: { $exists: true } },
    { "deliveryHistory.0": { $exists: true } }
  ]
};

const FILTERS: Record<StatusFilter, Document | null> = {
  all: null,
  not_recorded: andFilters(
    { status: { $in: ACTIVE_ORDER_STATES.filter((status) => status !== "delivered") } },
    { "deliveryTracking.status": { $exists: false } },
    { "deliveryHistory.0": { $exists: false } },
    sellerTrackingWithoutKnownStatus()
  ),
  pending_delivery: {
    $or: [
      { "deliveryTracking.status": "pending_delivery" },
      sellerTrackingWithStatus(["pending_delivery"])
    ]
  },
  in_transit: {
    $or: [
      { "deliveryTracking.status": { $in: ADVANCED_DELIVERY_STATES.filter((status) => status !== "delivered") } },
      sellerTrackingWithStatus(["handed_to_driver", "partially_fulfilled", "shipped", "out_for_delivery"])
    ]
  },
  delivered: {
    $or: [
      { "deliveryTracking.status": "delivered" },
      { status: "delivered" },
      sellerTrackingWithStatus(["delivered"])
    ]
  },
  needs_review: {
    $or: [
      { disputeStatus: { $in: ACTIVE_DISPUTE_STATES } },
      { "dispute.status": { $in: ACTIVE_DISPUTE_STATES } },
      { dispute: { $exists: true }, "dispute.status": { $nin: ["resolved", "closed", "dismissed", "resolved_buyer", "resolved_seller"] } },
      {
        "payment.status": { $ne: "paid" },
        $or: [
          { "deliveryTracking.status": { $in: ADVANCED_DELIVERY_STATES } },
          sellerTrackingWithStatus(ADVANCED_DELIVERY_STATES)
        ]
      },
      {
        status: { $in: ["cancelled", "refunded"] },
        $or: [
          { "deliveryTracking.status": { $in: ADVANCED_DELIVERY_STATES } },
          sellerTrackingWithStatus(ADVANCED_DELIVERY_STATES)
        ]
      }
    ]
  }
};

function stringValue(value: unknown, maxLength = 240): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function dateValue(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(typeof value === "string" || typeof value === "number" ? value : String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function recordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function isActiveDispute(order: RawOrder): boolean {
  const dispute = recordValue(order.dispute);
  const status = stringValue(dispute.status ?? order.disputeStatus).toLowerCase();
  if (!status) return Boolean(order.dispute || order.disputeStatus);
  return !["resolved", "closed", "dismissed", "resolved_buyer", "resolved_seller"].includes(status);
}

function buildSearchFilter(query: string): Document | null {
  if (!query) return null;
  const expression = new RegExp(escapeRegex(query), "i");
  const conditions: Document[] = [
    { status: expression },
    { "payment.reference": expression },
    { "items.name": expression },
    { "items.sellerName": expression },
    { "shipping.fullName": expression },
    { "shipping.phone": expression },
    { "shipping.city": expression },
    { "shipping.region": expression },
    { "deliveryTracking.status": expression },
    { "deliveryTracking.senderName": expression },
    { "deliveryTracking.senderPhone": expression },
    { "deliveryTracking.vehicle": expression },
    { "deliveryTracking.from": expression },
    { "deliveryTracking.to": expression },
    { "deliveryTracking.note": expression },
    { "deliveryHistory.event": expression },
    { "deliveryHistory.status": expression },
    { "deliveryHistory.sellerName": expression },
    { "deliveryHistory.senderName": expression },
    { "deliveryHistory.vehicle": expression },
    { "deliveryHistory.from": expression },
    { "deliveryHistory.to": expression },
    { "deliveryHistory.note": expression }
  ];
  if (ObjectId.isValid(query)) conditions.push({ _id: new ObjectId(query) });
  return { $or: conditions };
}

function trackingSummary(order: RawOrder) {
  const overall = recordValue(order.deliveryTracking) as TrackingFields;
  const history = Array.isArray(order.deliveryHistory) ? order.deliveryHistory : [];
  const sellerTracking = recordValue(order.sellerDeliveryTracking) as Record<string, TrackingFields>;
  const items = Array.isArray(order.items) ? order.items : [];
  const sellerIds = new Set<string>();

  for (const item of items) {
    const id = item.sellerId ? String(item.sellerId) : "";
    if (id) sellerIds.add(id);
  }
  for (const id of Object.keys(sellerTracking)) sellerIds.add(id);
  for (const event of history) {
    const id = event.sellerId ? String(event.sellerId) : "";
    if (id) sellerIds.add(id);
  }

  const sellers = [...sellerIds].map((sellerId) => {
    const tracking = recordValue(sellerTracking[sellerId]) as TrackingFields;
    const sellerItems = items.filter((item) => String(item.sellerId ?? "") === sellerId);
    const sellerEvents = history
      .filter((event) => String(event.sellerId ?? "") === sellerId)
      .slice()
      .sort((a, b) => (dateValue(b.createdAt) || "").localeCompare(dateValue(a.createdAt) || ""));
    const lastEvent = sellerEvents[0];
    const sellerName = sellerItems.map((item) => stringValue(item.sellerName, 160)).find(Boolean)
      || stringValue(lastEvent?.sellerName, 160)
      || "Seller";
    return {
      sellerId,
      sellerName,
      itemNames: sellerItems.map((item) => stringValue(item.name, 160)).filter(Boolean).slice(0, 12),
      status: stringValue(tracking.status, 60) || "not_recorded",
      senderName: stringValue(tracking.senderName, 120),
      senderPhone: stringValue(tracking.senderPhone, 40),
      vehicle: stringValue(tracking.vehicle, 40),
      deliveryTime: stringValue(tracking.deliveryTime, 80),
      from: stringValue(tracking.from, 160),
      to: stringValue(tracking.to, 160),
      note: stringValue(tracking.note, 300),
      updatedAt: dateValue(tracking.updatedAt ?? lastEvent?.createdAt),
      updatedBy: stringValue(tracking.updatedBy, 80),
      latestEvent: stringValue(lastEvent?.event ?? lastEvent?.status, 60)
    };
  });

  const sellerStatuses = sellers.map((seller) => seller.status);
  const allSellersDelivered = sellerStatuses.length > 0 && sellerStatuses.every((status) => status === "delivered");
  const hasSellerTransit = sellerStatuses.some((status) => ["handed_to_driver", "delivered", "partially_fulfilled", "shipped", "out_for_delivery"].includes(status));
  const overallStatus = allSellersDelivered
    ? "delivered"
    : hasSellerTransit
      ? "partially_fulfilled"
      : stringValue(overall.status, 60) || sellerStatuses.find((status) => status === "pending_delivery") || "not_recorded";

  const paymentStatus = stringValue(recordValue(order.payment).status, 60) || "unknown";
  const orderStatus = stringValue(order.status, 60) || "unknown";
  const hasDeliveryActivity = history.length > 0 || overallStatus !== "not_recorded";
  const activeDispute = isActiveDispute(order);
  const advancedDelivery = ADVANCED_DELIVERY_STATES.includes(overallStatus)
    || sellerStatuses.some((status) => ADVANCED_DELIVERY_STATES.includes(status));
  const deliveryOnUnpaidOrder = paymentStatus !== "paid" && advancedDelivery;
  const terminalWithDeliveryActivity = ["cancelled", "refunded"].includes(orderStatus) && hasDeliveryActivity;
  const hasTracking = hasDeliveryActivity || sellers.some((seller) => seller.status !== "not_recorded");

  const sortedHistory = history.slice().sort((a, b) => (dateValue(b.createdAt) || "").localeCompare(dateValue(a.createdAt) || ""));
  const events = sortedHistory.slice(0, 40).map((event) => ({
    event: stringValue(event.event ?? event.status, 60) || "tracking_update",
    status: stringValue(event.status, 60),
    sellerId: event.sellerId ? String(event.sellerId) : "",
    sellerName: stringValue(event.sellerName, 160) || sellers.find((seller) => seller.sellerId === String(event.sellerId ?? ""))?.sellerName || "Seller",
    senderName: stringValue(event.senderName, 120),
    senderPhone: stringValue(event.senderPhone, 40),
    vehicle: stringValue(event.vehicle, 40),
    deliveryTime: stringValue(event.deliveryTime, 80),
    from: stringValue(event.from, 160),
    to: stringValue(event.to, 160),
    note: stringValue(event.note, 300),
    updatedBy: stringValue(event.updatedBy, 80),
    createdAt: dateValue(event.createdAt)
  }));

  const shipping = recordValue(order.shipping);
  const itemRows = items.map((item) => ({
    name: stringValue(item.name, 160) || "Product",
    quantity: Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) > 0 ? Number(item.quantity) : 0,
    sellerName: stringValue(item.sellerName, 160) || "Seller"
  }));

  return {
    id: order._id.toString(),
    orderStatus,
    createdAt: dateValue(order.createdAt),
    updatedAt: dateValue(order.updatedAt),
    paymentStatus,
    paymentReference: stringValue(recordValue(order.payment).reference, 120),
    itemCount: itemRows.reduce((total, item) => total + item.quantity, 0),
    items: itemRows,
    total: Number.isFinite(Number(order.total)) ? Number(order.total) : null,
    currency: stringValue(order.currency, 8) === "GHS" ? "GHS" : "unknown",
    deliveryStatus: overallStatus,
    deliveryTracking: {
      status: stringValue(overall.status, 60),
      senderName: stringValue(overall.senderName, 120),
      senderPhone: stringValue(overall.senderPhone, 40),
      vehicle: stringValue(overall.vehicle, 40),
      deliveryTime: stringValue(overall.deliveryTime, 80),
      from: stringValue(overall.from, 160),
      to: stringValue(overall.to, 160),
      note: stringValue(overall.note, 300),
      updatedAt: dateValue(overall.updatedAt),
      updatedBy: stringValue(overall.updatedBy, 80)
    },
    sellers,
    history: events,
    buyer: {
      name: stringValue(shipping.fullName, 120),
      phone: stringValue(shipping.phone, 40),
      addressLine1: stringValue(shipping.addressLine1, 200),
      addressLine2: stringValue(shipping.addressLine2, 200),
      city: stringValue(shipping.city, 80),
      region: stringValue(shipping.region, 80),
      country: stringValue(shipping.country, 80)
    },
    flags: {
      hasTracking,
      hasDispute: activeDispute,
      deliveryOnUnpaidOrder,
      terminalWithDeliveryActivity,
      needsReview: activeDispute || deliveryOnUnpaidOrder || terminalWithDeliveryActivity
    }
  };
}

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, {
      status: 403,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || 1);
  const pageSize = Number(params.get("pageSize") || PAGE_SIZE);
  const rawStatus = params.get("status") || "all";
  const query = (params.get("q") || "").trim().slice(0, 100);

  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (!STATUS_FILTERS.includes(rawStatus as StatusFilter)) {
    return NextResponse.json({ error: "Invalid delivery status filter." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const status = rawStatus as StatusFilter;
  const db = await getDatabase();
  const orders = db.collection<RawOrder>("orders");
  const filter = andFilters(BASE_FILTER, FILTERS[status], buildSearchFilter(query));
  const [totalItems, results, counts] = await Promise.all([
    orders.countDocuments(filter),
    orders.find(filter, {
      projection: {
        status: 1, createdAt: 1, updatedAt: 1, total: 1, currency: 1, payment: 1,
        items: 1, shipping: 1, deliveryTracking: 1, sellerDeliveryTracking: 1,
        deliveryHistory: 1, dispute: 1, disputeStatus: 1
      }
    }).sort({ updatedAt: -1, createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    Promise.all([
      orders.countDocuments(BASE_FILTER),
      orders.countDocuments(andFilters(BASE_FILTER, FILTERS.pending_delivery)),
      orders.countDocuments(andFilters(BASE_FILTER, FILTERS.in_transit)),
      orders.countDocuments(andFilters(BASE_FILTER, FILTERS.delivered)),
      orders.countDocuments(andFilters(BASE_FILTER, FILTERS.not_recorded)),
      orders.countDocuments(andFilters(BASE_FILTER, FILTERS.needs_review))
    ])
  ]);

  const items = results.map(trackingSummary);
  return NextResponse.json({
    items,
    counts: {
      all: counts[0],
      pendingDelivery: counts[1],
      inTransit: counts[2],
      delivered: counts[3],
      notRecorded: counts[4],
      needsReview: counts[5]
    },
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
      hasPreviousPage: page > 1 && totalItems > 0,
      hasNextPage: page * pageSize < totalItems
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
