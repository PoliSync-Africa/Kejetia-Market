import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const WINDOW_DAYS = 90;
const MAX_ORDERS = 1500;
const HIGH_VALUE_GHS = 5000;

type OrderRecord = {
  _id: ObjectId;
  buyerId?: ObjectId | string;
  status?: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  currency?: string;
  total?: number;
  subtotal?: number;
  payment?: { status?: string; reference?: string; provider?: string };
  dispute?: { status?: string };
  disputeStatus?: string;
  financial?: { sellerPayoutStatus?: string; payoutHoldReason?: string };
};

function dateValue(value: unknown): Date | null {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}
function text(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function maskedId(value: unknown): string {
  const raw = String(value || "");
  return raw.length > 8 ? raw.slice(0, 4) + "…" + raw.slice(-4) : raw || "unknown";
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });

  const db = await getDatabase();
  const from = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [orders, activeDisputes, refunds, users] = await Promise.all([
    db.collection<OrderRecord>("orders").find(
      { createdAt: { $gte: from } },
      { projection: { buyerId: 1, status: 1, createdAt: 1, updatedAt: 1, currency: 1, total: 1, subtotal: 1, payment: 1, dispute: 1, disputeStatus: 1, financial: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(MAX_ORDERS).toArray(),
    db.collection("order_disputes").find(
      { status: { $in: ["open", "pending", "under_review", "escalated"] } },
      { projection: { orderId: 1, status: 1 } }
    ).limit(1000).toArray(),
    db.collection("payment_refunds").find(
      { createdAt: { $gte: from } },
      { projection: { orderId: 1, status: 1, amountSubunit: 1, createdAt: 1 } }
    ).limit(2000).toArray(),
    db.collection("users").find(
      { createdAt: { $gte: from } },
      { projection: { _id: 1, email: 1, phone: 1, createdAt: 1, role: 1 } }
    ).limit(5000).toArray()
  ]);

  const now = Date.now();
  const buyerOrders = new Map<string, OrderRecord[]>();
  const orderById = new Map<string, OrderRecord>();
  for (const order of orders) {
    const id = String(order.buyerId || "unknown");
    buyerOrders.set(id, [...(buyerOrders.get(id) || []), order]);
    orderById.set(String(order._id), order);
  }
  const failedStatuses = new Set(["failed", "declined", "error", "cancelled"]);
  const activeDisputeOrderIds = new Set(activeDisputes.map(item => String(item.orderId || "")));
  const refundsByOrder = new Map<string, number>();
  for (const refund of refunds) {
    const key = String(refund.orderId || "");
    refundsByOrder.set(key, (refundsByOrder.get(key) || 0) + 1);
  }

  const flagged: Array<{
    id: string; orderId: string; buyerRef: string; status: string; paymentStatus: string;
    amountGhs: number | null; createdAt: string | null; riskScore: number;
    riskLevel: "high" | "medium"; signals: string[];
  }> = [];

  let failedPaymentOrders = 0;
  let disputedOrders = 0;
  let highValueOrders = 0;
  let heldPayoutOrders = 0;
  let rapidOrderGroups = 0;

  for (const order of orders) {
    const buyerId = String(order.buyerId || "unknown");
    const buyerHistory = buyerOrders.get(buyerId) || [];
    const createdAt = dateValue(order.createdAt);
    const amount = typeof order.total === "number" && Number.isFinite(order.total) ? order.total : null;
    const paymentStatus = text(order.payment?.status) || "unknown";
    const status = text(order.status) || "unknown";
    const signals: string[] = [];
    let score = 0;

    if (failedStatuses.has(paymentStatus)) {
      score += 25; failedPaymentOrders++;
      const repeatedFailures = buyerHistory.filter(item => failedStatuses.has(text(item.payment?.status))).length;
      if (repeatedFailures >= 3) { score += 25; signals.push("Repeated failed or declined payments"); }
      else signals.push("Payment marked failed, declined or cancelled");
    }
    if (amount !== null && (order.currency === "GHS" || !order.currency) && amount >= HIGH_VALUE_GHS) {
      score += 20; highValueOrders++; signals.push("High-value order (GHS 5,000 or more)");
    }
    if (activeDisputeOrderIds.has(String(order._id)) || ["open", "pending", "under_review", "escalated"].includes(text(order.dispute?.status || order.disputeStatus))) {
      score += 30; disputedOrders++; signals.push("Active order dispute");
    }
    if (["held_pending_manual_review", "held", "blocked"].includes(text(order.financial?.sellerPayoutStatus))) {
      score += 25; heldPayoutOrders++; signals.push("Seller payout is on hold");
    }
    const recentBuyerOrders = buyerHistory.filter(item => {
      const itemDate = dateValue(item.createdAt);
      return createdAt && itemDate && Math.abs(createdAt.getTime() - itemDate.getTime()) <= 10 * 60 * 1000;
    });
    if (buyerId !== "unknown" && recentBuyerOrders.length >= 5) {
      score += 30; rapidOrderGroups++; signals.push("Five or more orders by the same account within 10 minutes");
    }
    const refundCount = refundsByOrder.get(String(order._id)) || 0;
    if (refundCount >= 2) { score += 20; signals.push("Multiple refund records for this order"); }
    if (status === "delivered" && ["pending", "failed", "declined", "unknown"].includes(paymentStatus)) {
      score += 20; signals.push("Delivery status conflicts with payment status");
    }
    if (createdAt && createdAt.getTime() > now) {
      score += 15; signals.push("Order timestamp is in the future");
    }
    if (score >= 25) {
      flagged.push({
        id: String(order._id), orderId: maskedId(order._id), buyerRef: maskedId(order.buyerId),
        status, paymentStatus, amountGhs: amount, createdAt: createdAt?.toISOString() || null,
        riskScore: Math.min(score, 100), riskLevel: score >= 60 ? "high" : "medium", signals
      });
    }
  }

  const duplicateCounts = new Map<string, number>();
  for (const user of users) {
    for (const key of [text(user.email), text(user.phone)]) {
      if (key) duplicateCounts.set(key, (duplicateCounts.get(key) || 0) + 1);
    }
  }
  const duplicateContacts = [...duplicateCounts.values()].filter(count => count > 1).length;
  flagged.sort((a, b) => b.riskScore - a.riskScore || (b.createdAt || "").localeCompare(a.createdAt || ""));

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    scannedOrders: orders.length,
    truncated: orders.length === MAX_ORDERS,
    summary: {
      flaggedOrders: flagged.length,
      highRisk: flagged.filter(item => item.riskLevel === "high").length,
      mediumRisk: flagged.filter(item => item.riskLevel === "medium").length,
      failedPaymentOrders,
      activeDisputes: activeDisputes.length,
      highValueOrders,
      payoutHolds: heldPayoutOrders,
      repeatedOrderSignals: rapidOrderGroups,
      duplicateContactValues: duplicateContacts
    },
    signals: flagged.slice(0, 100),
    limitations: [
      "Rules-based triage, not a trained machine-learning model or a finding of fraud.",
      "Contact matches are aggregate counts only; shared household or business contact details can be legitimate.",
      "Review payment-provider evidence, order history and delivery records before taking action.",
      "This panel does not block accounts, cancel orders, or release/hold funds automatically."
    ]
  }, { headers: NO_STORE });
}
