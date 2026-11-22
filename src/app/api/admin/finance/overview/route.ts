import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!user) return NextResponse.json({ error: "Super-admin access required." }, { status: 403 });

  const db = await getDatabase();
  const [paid, pending, cancelled, ledger, payoutRows, subscriptionRows] = await Promise.all([
    db.collection("orders").countDocuments({ status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] } }),
    db.collection("orders").countDocuments({ status: "pending_payment" }),
    db.collection("orders").countDocuments({ status: "cancelled" }),
    db.collection("financial_ledger").aggregate([
      { $match: { type: "sale" } },
      { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" }, sellerNet: { $sum: "$sellerNet" } } }
    ]).toArray(),
    db.collection("seller_payouts").aggregate([
      { $group: {
        _id: { $ifNull: ["$status", "unknown"] },
        count: { $sum: 1 },
        gross: { $sum: { $ifNull: ["$gross", 0] } },
        platformFee: { $sum: { $ifNull: ["$platformFee", 0] } },
        sellerNet: { $sum: { $ifNull: ["$sellerNet", 0] } },
        paidAmount: { $sum: { $ifNull: ["$paidAmount", 0] } }
      } },
      { $sort: { _id: 1 } }
    ]).toArray(),
    db.collection("vendor_subscription_payments").aggregate([
      { $match: { status: "paid", currency: "GHS" } },
      { $group: { _id: null, revenueGhs: { $sum: { $ifNull: ["$amountGhs", 0] } }, paidPayments: { $sum: 1 } } }
    ]).toArray()
  ]);

  const totals = ledger[0] || { gross: 0, platformFee: 0, sellerNet: 0 };
  const subscriptionTotals = subscriptionRows[0] || { revenueGhs: 0, paidPayments: 0 };
  const payouts = payoutRows.map((row) => ({
    status: typeof row._id === "string" ? row._id : "unknown",
    count: Number.isSafeInteger(row.count) ? row.count : 0,
    gross: Number.isFinite(row.gross) ? row.gross : 0,
    platformFee: Number.isFinite(row.platformFee) ? row.platformFee : 0,
    sellerNet: Number.isFinite(row.sellerNet) ? row.sellerNet : 0,
    paidAmount: Number.isFinite(row.paidAmount) ? row.paidAmount : 0
  }));
  return NextResponse.json({
    currency: "GHS",
    orders: { paid, pendingPayment: pending, cancelled },
    ledger: totals,
    subscriptions: { revenueGhs: Number.isFinite(subscriptionTotals.revenueGhs) ? subscriptionTotals.revenueGhs : 0, paidPayments: Number.isSafeInteger(subscriptionTotals.paidPayments) ? subscriptionTotals.paidPayments : 0 },
    payoutRecords: payouts.reduce((sum, payout) => sum + payout.count, 0),
    payouts
  }, { headers: { "Cache-Control": "no-store" } });
}
