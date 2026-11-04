import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Allocation = {
  sellerId?: string | ObjectId;
  itemId?: string;
  productName?: string;
  quantity?: number;
  grossMerchandise?: number;
  commission?: number;
  sellerNet?: number;
  payoutStatus?: string;
  deliveryStatus?: string;
  payoutEligibleAt?: Date | string;
};
type ReconciliationRequest = { itemId?: string; status?: string; requestedAt?: Date | string };
type SellerFinanceOrder = {
  _id: ObjectId;
  createdAt?: Date | string;
  currency?: string;
  payment?: { status?: string };
  status?: string;
  dispute?: { status?: string };
  disputeStatus?: string;
  financial?: { itemAllocations?: Allocation[]; allocations?: { items?: Allocation[] } };
  reconciliationRequests?: ReconciliationRequest[];
};

const ACTIVE_REVIEW = ["pending_manual_review", "under_review", "approved_pending_action"];
const ACTIVE_DISPUTES = ["open", "pending", "under_review", "escalated"];

function amount(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : 0;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || "1");
  const pageSize = Number(params.get("pageSize") || "25");
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return NextResponse.json({ error: "Invalid statement page or page size." }, { status: 400 });
  }

  const sellerId = user._id.toString();
  const sellerIds = ObjectId.isValid(sellerId) ? [sellerId, new ObjectId(sellerId)] : [sellerId];
  const filter = {
    "payment.status": "paid",
    currency: "GHS",
    status: { $nin: ["cancelled", "refunded"] },
    $or: [
      { "financial.itemAllocations.sellerId": { $in: sellerIds } },
      { "financial.allocations.items.sellerId": { $in: sellerIds } }
    ]
  };
  const db = await getDatabase();
  const [totalOrders, orders] = await Promise.all([
    db.collection("orders").countDocuments(filter),
    db.collection("orders").find(filter, {
      projection: {
        _id: 1, createdAt: 1, currency: 1, payment: 1, status: 1,
        dispute: 1, disputeStatus: 1,
        "financial.itemAllocations": 1, "financial.allocations.items": 1,
        reconciliationRequests: 1
      }
    }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray() as Promise<SellerFinanceOrder[]>
  ]);

  const rows = orders.flatMap((order) => {
    const allocations = order.financial?.itemAllocations?.length
      ? order.financial.itemAllocations
      : order.financial?.allocations?.items || [];
    const dispute = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
    return allocations
      .filter((allocation) => String(allocation.sellerId ?? "").toLowerCase() === sellerId.toLowerCase())
      .map((allocation) => {
        const itemId = String(allocation.itemId || "");
        const request = (order.reconciliationRequests || []).find((entry) =>
          String(entry.itemId || "").toLowerCase() === itemId.toLowerCase() &&
          ACTIVE_REVIEW.includes(String(entry.status || ""))
        );
        const payoutStatus = String(allocation.payoutStatus || "held_pending_delivery_confirmation");
        const status = ["released", "transferred"].includes(payoutStatus)
          ? "settled"
          : request ? "under_review"
          : ACTIVE_DISPUTES.includes(dispute) ? "held_dispute"
          : payoutStatus === "eligible_pending_settlement" ? "eligible_for_settlement_review"
          : payoutStatus === "cancelled" ? "cancelled"
          : "held_pending_confirmation";
        return {
          orderReference: order._id.toString(),
          orderDate: order.createdAt ?? null,
          itemId,
          productName: String(allocation.productName || "Product"),
          quantity: amount(allocation.quantity),
          gross: amount(allocation.grossMerchandise),
          commission: amount(allocation.commission),
          sellerNet: amount(allocation.sellerNet),
          deliveryStatus: String(allocation.deliveryStatus || "awaiting_delivery"),
          payoutStatus,
          statementStatus: status,
          reconciliationRequestedAt: request?.requestedAt ?? null
        };
      });
  });

  return NextResponse.json({
    currency: "GHS",
    items: rows,
    pagination: {
      page, pageSize, totalOrders,
      totalPages: Math.ceil(totalOrders / pageSize),
      hasPreviousPage: page > 1,
      hasNextPage: page * pageSize < totalOrders
    },
    note: "Amounts come from verified paid-order item allocations. Eligible amounts await Super Admin settlement authorization. This statement does not initiate transfers."
  }, { headers: { "Cache-Control": "no-store" } });
}
