import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const [settings, activeProducts, pendingSellerApplications] = await Promise.all([
    db.collection("platform_settings").findOne({ _id: "marketplace" }),
    db.collection("products").countDocuments({ status: "active" }),
    db.collection("seller_applications").countDocuments({ status: { $in: ["pending", "submitted", "under_review"] } })
  ]);
  return NextResponse.json({
    settings: {
      platformFeePercent: 5,
      currency: "GHS",
      defaultLowStockThreshold: Number.isSafeInteger(settings?.defaultLowStockThreshold) && settings.defaultLowStockThreshold >= 0 && settings.defaultLowStockThreshold <= 100000 ? settings.defaultLowStockThreshold : 20,
      sellerListingRequiresApproval: true,
      taxCollectionEnabled: false,
      writableConfigurationAvailable: false
    },
    operationalCounts: { activeProducts, pendingSellerApplications },
    notice: "Fee, tax and approval policy values are enforced by application code. Editing them here is intentionally disabled until each dependent workflow reads the same validated configuration and has migration, audit and rollback coverage."
  }, { headers: { "Cache-Control": "no-store" } });
}
