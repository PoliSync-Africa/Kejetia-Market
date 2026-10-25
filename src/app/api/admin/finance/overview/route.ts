import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !["admin", "super_admin", "staff"].includes(user.role)) return NextResponse.json({ error: "Administrative access required." }, { status: 403 });

  const db = await getDatabase();
  const [paid, pending, cancelled, ledger] = await Promise.all([
    db.collection("orders").countDocuments({ status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "delivered"] } }),
    db.collection("orders").countDocuments({ status: "pending_payment" }),
    db.collection("orders").countDocuments({ status: "cancelled" }),
    db.collection("financial_ledger").aggregate([
      { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" }, sellerNet: { $sum: "$sellerNet" } } }
    ]).toArray()
  ]);

  const totals = ledger[0] || { gross: 0, platformFee: 0, sellerNet: 0 };
  return NextResponse.json({
    currency: "GHS",
    orders: { paid, pendingPayment: pending, cancelled },
    ledger: totals,
    commissionBps: process.env.PLATFORM_COMMISSION_BPS?.trim() && Number.isFinite(Number(process.env.PLATFORM_COMMISSION_BPS))
      ? Math.max(0, Math.min(10000, Math.round(Number(process.env.PLATFORM_COMMISSION_BPS))))
      : 370,
    commissionRatePercent: (process.env.PLATFORM_COMMISSION_BPS?.trim() && Number.isFinite(Number(process.env.PLATFORM_COMMISSION_BPS))
      ? Math.max(0, Math.min(10000, Math.round(Number(process.env.PLATFORM_COMMISSION_BPS))))
      : 370) / 100
  }, { headers: { "Cache-Control": "no-store" } });
}
