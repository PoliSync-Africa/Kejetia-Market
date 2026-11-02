import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) return NextResponse.json({ error: "Super-admin access required." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const [paid, pending, cancelled, ledger] = await Promise.all([
    db.collection("orders").countDocuments({ status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "delivered"] } }),
    db.collection("orders").countDocuments({ status: "pending_payment" }),
    db.collection("orders").countDocuments({ status: "cancelled" }),
    db.collection("financial_ledger").aggregate([
      { $match: { type: "sale" } },
      { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" }, sellerNet: { $sum: "$sellerNet" } } }
    ]).toArray()
  ]);

  const totals = ledger[0] || { gross: 0, platformFee: 0, sellerNet: 0 };
  return NextResponse.json({
    currency: "GHS",
    orders: { paid, pendingPayment: pending, cancelled },
    ledger: totals,
    commissionBps: 370,
    commissionRatePercent: 3.7
  }, { headers: { "Cache-Control": "no-store" } });
}
