import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const DEFAULT_PRICING = {
  currency: "GHS",
  version: 2,
  launchDiscountPercent: 8,
  maxStandardDiscountPercent: 8,
  productPromotions: {
    durationPackages: [{ id: "starter", label: "Starter", days: 7, priceGHS: 50 }, { id: "growth", label: "Growth", days: 14, priceGHS: 90 }, { id: "premium", label: "Premium", days: 30, priceGHS: 170 }],
    addOns: [{ id: "homepage", label: "Homepage Feature", days: 7, priceGHS: 500 }, { id: "category", label: "Category Feature", days: 7, priceGHS: 250 }],
    bundle: { productCount: 5, days: 7, priceGHS: 200 },
    performance: { enabled: false, cpmPer1000GHS: 10, cpcGHS: 0.2, minimumBudgetGHS: 50 }
  },
  entityAdvertising: {
    fixedPackages: [{ id: "category_banner", label: "Category Banner", days: 7, priceGHS: 250 }, { id: "homepage_banner", label: "Homepage Media Carousel", days: 7, priceGHS: 500 }, { id: "featured_campaign", label: "Business Campaign", days: 7, priceGHS: 1000 }, { id: "multi_placement", label: "Multi-placement Campaign", days: 30, priceGHS: 3000 }, { id: "monthly_brand", label: "Monthly Brand Campaign", days: 30, priceGHS: 1500 }],
    performance: { enabled: false, cpmMinGHS: 10, cpmMaxGHS: 30, cpcMinGHS: 0.2, cpcMaxGHS: 0.6, minimumBudgetGHS: 100 },
    enterpriseQuotesEnabled: true
  },
  updatedAt: null
};

export async function GET() {
  const db = await getDatabase();
  const saved = await db.collection("pricing_configs").findOne({ key: "marketplace-default" });
  const savedVersion = Number(saved?.pricing?.version || 0);
  // Migrate pre-v2 pricing to the current published schedule; preserve newer admin-managed schedules.
  const pricing = savedVersion >= 2 ? saved!.pricing : DEFAULT_PRICING;
  return NextResponse.json({ pricing }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) return NextResponse.json({ error: "Super-admin access required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const pricing = body?.pricing;
  if (!pricing || pricing.currency !== "GHS" || !Array.isArray(pricing.productPromotions?.durationPackages) || !Array.isArray(pricing.entityAdvertising?.fixedPackages)) {
    return NextResponse.json({ error: "Invalid pricing configuration." }, { status: 400 });
  }
  const numbers = [
    ...pricing.productPromotions.durationPackages.map((item: {priceGHS?: number}) => item.priceGHS),
    ...pricing.entityAdvertising.fixedPackages.map((item: {priceGHS?: number}) => item.priceGHS)
  ];
  if (numbers.some((value: unknown) => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10000000)) {
    return NextResponse.json({ error: "Prices must be valid non-negative GHS amounts." }, { status: 400 });
  }
  const db = await getDatabase();
  const nextPricing = { ...pricing, version: Number(pricing.version || 1) + 1, updatedAt: new Date(), updatedBy: superAdmin._id };
  await db.collection("pricing_configs").updateOne(
    { key: "marketplace-default" },
    { $set: { key: "marketplace-default", pricing: nextPricing, updatedAt: new Date(), updatedBy: superAdmin._id }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true }
  );
  await db.collection("admin_audit_log").insertOne({ action: "marketplace_pricing_updated", actorId: superAdmin._id, actorType: "super_admin", createdAt: new Date(), pricingVersion: nextPricing.version });
  return NextResponse.json({ pricing: nextPricing });
}
