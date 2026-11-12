import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentAdminPanelViewer } from "@/lib/admin-panel-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
const STATUSES = ["pending_payment", "processing", "paid", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered", "cancelled", "refunded"] as const;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
const viewer = await getCurrentAdminPanelViewer("orders:read");
  if (!viewer) return NextResponse.json({ error: "Super Admin access with recent MFA or the required staff permission is needed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (viewer.kind === "mfa-required") return NextResponse.json({ error: "Recent MFA verification is required. Verify again to continue.", code: "MFA_STEP_UP_REQUIRED" }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || 1);
  const pageSize = Number(params.get("pageSize") || PAGE_SIZE);
  const status = params.get("status") || "all";
  const q = (params.get("q") || "").trim().slice(0, 100);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400 });
  }
  if (status !== "all" && !STATUSES.includes(status as typeof STATUSES[number])) {
    return NextResponse.json({ error: "Invalid order status filter." }, { status: 400 });
  }

  const filter: Record<string, unknown> = {};
  if (status !== "all") filter.status = status;
  if (q) {
    const expression = new RegExp(escapeRegex(q), "i");
    const conditions: Record<string, unknown>[] = [
      { status: expression },
      { "payment.reference": expression },
      { "items.name": expression }
    ];
    if (ObjectId.isValid(q)) conditions.push({ _id: new ObjectId(q) });
    filter.$or = conditions;
  }

  const db = await getDatabase();
  const [totalItems, orders, counts] = await Promise.all([
    db.collection("orders").countDocuments(filter),
    db.collection("orders").find(filter, { projection: {
      buyerId: 1, status: 1, createdAt: 1, updatedAt: 1, currency: 1, subtotal: 1,
      total: 1, platformFee: 1, payment: 1, items: 1, dispute: 1, disputeStatus: 1,
      deliveryTracking: 1, sellerDeliveryTracking: 1, inventoryRestored: 1
    }}).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    Promise.all(STATUSES.map(async key => [key, await db.collection("orders").countDocuments({ status: key })] as const))
  ]);

  const items = orders.map(order => ({
    id: order._id.toString(),
    status: typeof order.status === "string" ? order.status : "unknown",
    createdAt: order.createdAt ?? null,
    updatedAt: order.updatedAt ?? null,
    currency: order.currency === "GHS" ? "GHS" : "unknown",
    subtotal: Number.isFinite(Number(order.subtotal)) ? Number(order.subtotal) : null,
    total: Number.isFinite(Number(order.total)) ? Number(order.total) : null,
    platformFee: Number.isFinite(Number(order.platformFee)) ? Number(order.platformFee) : null,
    itemCount: Array.isArray(order.items) ? order.items.reduce((sum: number, item: Record<string, unknown>) => sum + (Number.isSafeInteger(Number(item.quantity)) ? Number(item.quantity) : 0), 0) : 0,
    paymentStatus: typeof order.payment?.status === "string" ? order.payment.status : "unknown",
    hasDispute: Boolean(order.dispute || order.disputeStatus),
    deliveryStatus: typeof order.deliveryTracking?.status === "string" ? order.deliveryTracking.status : null,
    inventoryRestored: order.inventoryRestored === true
  }));

  return NextResponse.json({ items, counts: Object.fromEntries(counts), pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) } }, { headers: { "Cache-Control": "no-store" } });
}
