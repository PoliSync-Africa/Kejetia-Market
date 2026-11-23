import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { FEATURED_SEASONAL_PROMOTIONS, resolveActiveFeaturedPromotionKey, getActiveFeaturedPromotionLabel } from "@/lib/featured-promotion-calendar";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const db = await getDatabase();
    const settings = await db.collection<{ _id: string; schedule?: unknown; updatedAt?: Date; updatedBy?: unknown; defaultLowStockThreshold?: number }>("platform_settings").findOne(
      { _id: "featured_promotion_calendar" },
      { projection: { schedule: 1 } }
    );
    const schedule = Array.isArray(settings?.schedule) ? settings.schedule : [];
    const activeKey = resolveActiveFeaturedPromotionKey(schedule);
    return NextResponse.json({
      activeKey,
      activeLabel: getActiveFeaturedPromotionLabel(activeKey),
      seasonalPromotions: FEATURED_SEASONAL_PROMOTIONS.map(({ key, label }) => ({ key, label, active: key === activeKey }))
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Fail closed: no seasonal vendor promotion should be surfaced if the governing schedule cannot be read.
    return NextResponse.json({ activeKey: null, activeLabel: null, seasonalPromotions: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
