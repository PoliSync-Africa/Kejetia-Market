import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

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
  const user = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!user) return NextResponse.json({ error: "Super-admin access required." }, { status: 403 });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind !== "ok") {
    const status = parsed.kind === "too_large" ? 413 : 400;
    return NextResponse.json({ error: parsed.kind === "too_large" ? "Pricing payload is too large." : "Invalid JSON request body." }, { status });
  }
  const pricing = parsed.value.pricing as Record<string, unknown> | undefined;
  const productPromotions = pricing?.productPromotions as { durationPackages?: unknown[] } | undefined;
  const entityAdvertising = pricing?.entityAdvertising as { fixedPackages?: unknown[] } | undefined;
  const durationPackages = productPromotions?.durationPackages;
  const fixedPackages = entityAdvertising?.fixedPackages;
  if (
    !pricing ||
    pricing.currency !== "GHS" ||
    !Array.isArray(durationPackages) ||
    !Array.isArray(fixedPackages) ||
    durationPackages.length > 100 ||
    fixedPackages.length > 100
  ) {
    return NextResponse.json({ error: "Invalid pricing configuration." }, { status: 400 });
  }
  const items = [...durationPackages, ...fixedPackages];
  const validItems = items.every((item) =>
    item !== null &&
    typeof item === "object" &&
    !Array.isArray(item) &&
    typeof (item as { priceGHS?: unknown }).priceGHS === "number" &&
    Number.isFinite((item as { priceGHS: number }).priceGHS) &&
    (item as { priceGHS: number }).priceGHS >= 0 &&
    (item as { priceGHS: number }).priceGHS <= 10000000
  );
  if (!validItems) {
    return NextResponse.json({ error: "Prices must be valid non-negative GHS amounts." }, { status: 400 });
  }
  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const session = client.startSession();
  const now = new Date();
  const nextPricing = { ...pricing, version: Number(pricing.version || 1) + 1, updatedAt: now, updatedBy: user._id };
  try {
    await session.withTransaction(async () => {
      await db.collection("pricing_configs").updateOne(
        { key: "marketplace-default" },
        { $set: { key: "marketplace-default", pricing: nextPricing, updatedAt: now, updatedBy: user._id }, $setOnInsert: { createdAt: now } },
        { upsert: true, session }
      );
      await db.collection("admin_audit_log").insertOne({
        action: "marketplace_pricing_updated",
        actorId: user._id,
        actorType: "super_admin",
        targetType: "pricing_config",
        targetId: "marketplace-default",
        createdAt: now,
        pricingVersion: nextPricing.version
      }, { session });
    });
  } finally {
    await session.endSession();
  }
  return NextResponse.json({ pricing: nextPricing }, { headers: { "Cache-Control": "no-store" } });
}
