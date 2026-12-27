import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { ensureAnalyticsIndexes, utcRange } from "@/lib/marketplace-analytics";

export const dynamic = "force-dynamic";
type EventCount = { _id: string; count: number };
type TrendRow = { _id: { day: string; event: string }; count: number };
type PageRow = { path: string; views: number; uniqueVisitors: number };
type SourceRow = { _id: string; visits: number };
type DeviceRow = { _id: string; views: number };

const periods = new Set(["daily", "weekly", "monthly", "quarterly", "annual", "30days"]);

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const period = new URL(request.url).searchParams.get("period") || "30days";
  if (!periods.has(period)) return NextResponse.json({ error: "Unsupported reporting period." }, { status: 400 });
  const { from, to } = utcRange(period);
  const db = await getDatabase();
  await ensureAnalyticsIndexes(db);
  const events = db.collection("marketplace_analytics_events");
  const range = { createdAt: { $gte: from, $lte: to } };
  const [eventTotals, visitors, sessions, dailyTrend, topPages, sources, devices, marketplace, previousCount, reports] = await Promise.all([
    events.aggregate<EventCount>([{ $match: range }, { $group: { _id: "$event", count: { $sum: 1 } } }]).toArray(),
    events.distinct("visitorKey", range),
    events.distinct("sessionKey", { ...range, sessionKey: { $ne: null } }),
    events.aggregate<TrendRow>([
      { $match: range },
      { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, event: "$event" }, count: { $sum: 1 } } },
      { $sort: { "_id.day": 1 } }, { $limit: 500 }
    ]).toArray(),
    events.aggregate<PageRow>([{ $match: { ...range, event: "page_view" } }, { $group: { _id: "$path", views: { $sum: 1 }, visitors: { $addToSet: "$visitorKey" } } }, { $project: { path: "$_id", views: 1, uniqueVisitors: { $size: "$visitors" } } }, { $sort: { views: -1 } }, { $limit: 10 }]).toArray(),
    events.aggregate<SourceRow>([{ $match: { ...range, event: "page_view" } }, { $group: { _id: "$source", visits: { $sum: 1 } } }, { $sort: { visits: -1 } }, { $limit: 10 }]).toArray(),
    events.aggregate<DeviceRow>([{ $match: { ...range, event: "page_view" } }, { $group: { _id: "$deviceClass", views: { $sum: 1 } } }, { $sort: { views: -1 } }]).toArray(),
    Promise.all([
      db.collection("orders").countDocuments({ createdAt: range.createdAt, status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] } }),
      db.collection("products").countDocuments({ status: "active" }),
      db.collection("seller_profiles").countDocuments({ status: "approved" }),
      db.collection("financial_ledger").aggregate<{ gross: number; platformFee: number }>([{ $match: { createdAt: range.createdAt, type: "sale" } }, { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" } } }]).toArray()
    ]),
    events.countDocuments({ createdAt: { $gte: new Date(from.getTime() - (to.getTime() - from.getTime() + 1)), $lt: from } }),
    db.collection("marketplace_analytics_reports").find({}, { projection: { _id: 0, reportId: 1, title: 1, period: 1, from: 1, to: 1, createdAt: 1, status: 1 } }).sort({ createdAt: -1 }).limit(20).toArray()
  ]);
  const eventMap = Object.fromEntries(eventTotals.map(row => [row._id, row.count]));
  const [paidOrders, activeListings, approvedSellers, ledgerRows] = marketplace;
  const ledger = ledgerRows[0] || { gross: 0, platformFee: 0 };
  const pageViews = eventMap.page_view || 0;
  const checkouts = eventMap.begin_checkout || 0;
  const purchases = eventMap.purchase || 0;
  return NextResponse.json({
    period, range: { from: from.toISOString(), to: to.toISOString() },
    analytics: { available: pageViews > 0, visitors: visitors.length, sessions: sessions.length, pageViews, productViews: eventMap.product_view || 0, searches: eventMap.search || 0, contactClicks: eventMap.contact_click || 0, addToCart: eventMap.add_to_cart || 0, checkouts, trackedPurchases: purchases, signUps: eventMap.sign_up || 0, conversionRate: visitors.length ? Number((purchases / visitors.length * 100).toFixed(2)) : 0, previousPeriodEvents: previousCount },
    eventsByType: eventMap,
    trend: dailyTrend.map(row => ({ day: row._id.day, event: row._id.event, count: row.count })),
    topPages: topPages.map(row => ({ path: row.path, views: row.views, uniqueVisitors: row.uniqueVisitors })),
    trafficSources: sources.map(row => ({ source: row._id || "direct", visits: row.visits })),
    devices: devices.map(row => ({ device: row._id, views: row.views })),
    marketplace: { paidOrders, activeListings, approvedSellers, grossSalesGhs: Number(ledger.gross || 0), platformFeesGhs: Number(ledger.platformFee || 0) },
    reports, integrationStatus: { firstPartyAnalytics: pageViews > 0 ? "collecting" : "awaiting_consent_or_traffic", searchConsole: process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL && process.env.GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN ? "configured" : "not_configured" }
  }, { headers: { "Cache-Control": "no-store" } });
}
