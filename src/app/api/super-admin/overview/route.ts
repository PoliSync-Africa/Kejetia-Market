import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const PAID_ORDER_STATES = ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"];
const ACTIVE_DISPUTE_STATES = ["open", "pending", "under_review", "escalated"];
const HELD_PAYOUT_STATES = ["held", "held_pending_delivery_confirmation", "held_pending_manual_review", "disputed", "blocked"];
const ELIGIBLE_PAYOUT_STATES = ["eligible", "eligible_pending_settlement"];

export async function GET() {
  // First distinguish a missing/invalid privileged session from an active session
  // whose recent-MFA window has expired. Sensitive aggregates remain gated below.
  const admin = await getCurrentSuperAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Super Admin access required.", code: "SUPER_ADMIN_AUTH_REQUIRED" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const recentlyVerifiedAdmin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentlyVerifiedAdmin) {
    return NextResponse.json(
      {
        error: "Your security verification has expired. Verify your identity to refresh these figures.",
        code: "RECENT_MFA_REQUIRED"
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const db = await getDatabase();
  const [paidOrders, pendingPaymentOrders, cancelledOrders, activeProducts, pendingProducts, pendingSellers, activeDisputes, pendingAdvertisers, ledger, heldPayouts, eligiblePayouts] = await Promise.all([
    db.collection("orders").countDocuments({ status: { $in: PAID_ORDER_STATES } }),
    db.collection("orders").countDocuments({ status: "pending_payment" }),
    db.collection("orders").countDocuments({ status: "cancelled" }),
    db.collection("products").countDocuments({ status: "active" }),
    db.collection("products").countDocuments({ status: "pending_review" }),
    db.collection("seller_profiles").countDocuments({ status: "pending" }),
    db.collection("order_disputes").countDocuments({ status: { $in: ACTIVE_DISPUTE_STATES } }),
    db.collection("advertiser_applications").countDocuments({ status: "pending" }),
    db.collection("financial_ledger").aggregate([
      { $match: { type: "sale" } },
      { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" }, sellerNet: { $sum: "$sellerNet" } } }
    ]).toArray(),
    db.collection("seller_payouts").countDocuments({ status: { $in: HELD_PAYOUT_STATES } }),
    db.collection("seller_payouts").countDocuments({ status: { $in: ELIGIBLE_PAYOUT_STATES } })
  ]);

  const totals = ledger[0] || { gross: 0, platformFee: 0, sellerNet: 0 };
  return NextResponse.json({
    currency: "GHS",
    orders: { paid: paidOrders, pendingPayment: pendingPaymentOrders, cancelled: cancelledOrders },
    catalogue: { activeProducts, pendingProducts },
    queues: { pendingSellers, activeDisputes, pendingAdvertisers },
    finance: {
      gross: Number.isFinite(totals.gross) ? totals.gross : 0,
      platformFee: Number.isFinite(totals.platformFee) ? totals.platformFee : 0,
      sellerNet: Number.isFinite(totals.sellerNet) ? totals.sellerNet : 0,
      heldPayouts,
      eligiblePayouts,
      commissionRatePercent: 5
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
