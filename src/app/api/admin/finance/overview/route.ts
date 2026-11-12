import { NextResponse } from "next/server";
import { getCurrentAdminPanelViewer } from "@/lib/admin-panel-auth";
import { getDatabase } from "@/lib/mongodb";
import { DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET() {
const viewer = await getCurrentAdminPanelViewer("finance:read");
  if (!viewer) return NextResponse.json({ error: "Super Admin access with recent MFA or the required staff permission is needed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (viewer.kind === "mfa-required") return NextResponse.json({ error: "Recent MFA verification is required. Verify again to continue.", code: "MFA_STEP_UP_REQUIRED" }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const [paid, pending, cancelled, ledger] = await Promise.all([
    db.collection("orders").countDocuments({ status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] } }),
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
    commissionBps: DEFAULT_PLATFORM_FEE_BPS,
    commissionRatePercent: DEFAULT_PLATFORM_FEE_BPS / 100
  }, { headers: { "Cache-Control": "no-store" } });
}
