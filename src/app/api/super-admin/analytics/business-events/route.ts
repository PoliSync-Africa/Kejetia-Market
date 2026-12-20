import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { BUSINESS_EVENTS } from "@/lib/kejetia-assist-rules.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const DAY_MS = 24 * 60 * 60 * 1000;

/** Counts for the Super Admin: promotions sent, payments confirmed, complaints sent and promotion views. */
export async function GET() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403, headers: NO_STORE });
  const db = await getDatabase();
  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * DAY_MS);
  const since7 = new Date(now.getTime() - 7 * DAY_MS);
  const [events, breakdown, adEvents] = await Promise.all([
    db.collection("marketplace_business_events").aggregate([
      { $match: { createdAt: { $gte: since30 }, event: { $in: [...BUSINESS_EVENTS] } } },
      { $group: { _id: "$event", last30Days: { $sum: 1 }, last7Days: { $sum: { $cond: [{ $gte: ["$createdAt", since7] }, 1, 0] } }, amount: { $sum: { $ifNull: ["$amount", 0] } } } }
    ]).toArray(),
    db.collection("marketplace_business_events").aggregate([
      { $match: { createdAt: { $gte: since30 }, event: { $in: [...BUSINESS_EVENTS] } } },
      { $group: { _id: { event: "$event", detail: { $ifNull: ["$placement", { $ifNull: ["$method", { $ifNull: ["$category", "other"] }] }] } }, count: { $sum: 1 } } },
      { $sort: { count: -1 } }, { $limit: 40 }
    ]).toArray(),
    db.collection("advertising_campaign_events").aggregate([
      { $match: { createdAt: { $gte: since30 } } },
      { $group: { _id: { eventType: "$eventType", placement: "$placement" }, last30Days: { $sum: 1 }, last7Days: { $sum: { $cond: [{ $gte: ["$createdAt", since7] }, 1, 0] } } } }
    ]).toArray()
  ]);
  const byEvent = new Map(events.map(row => [String(row._id), row]));
  const total = (type: string, field: "last7Days" | "last30Days") => adEvents.filter(row => row._id?.eventType === type).reduce((sum, row) => sum + Number(row[field] || 0), 0);
  return NextResponse.json({
    generatedAt: now.toISOString(),
    events: BUSINESS_EVENTS.map(event => ({
      event,
      last7Days: Number(byEvent.get(event)?.last7Days || 0),
      last30Days: Number(byEvent.get(event)?.last30Days || 0),
      amountGhs: event === "complaint_submission" ? null : Math.round(Number(byEvent.get(event)?.amount || 0) * 100) / 100,
      breakdown: breakdown.filter(row => row._id?.event === event).map(row => ({ label: String(row._id?.detail || "other"), count: Number(row.count || 0) }))
    })),
    promotionViews: {
      last7Days: total("impression", "last7Days"), last30Days: total("impression", "last30Days"),
      clicksLast7Days: total("click", "last7Days"), clicksLast30Days: total("click", "last30Days"),
      byPlacement: adEvents.filter(row => row._id?.eventType === "impression").map(row => ({ label: String(row._id?.placement || "unknown"), count: Number(row.last30Days || 0) })).sort((a, b) => b.count - a.count),
      basis: "Shoppers who allowed measurement, counted once per promotion per day"
    }
  }, { headers: NO_STORE });
}
