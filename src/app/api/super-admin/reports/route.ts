import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { ensureAnalyticsIndexes, makeReportId, utcRange } from "@/lib/marketplace-analytics";

export const dynamic = "force-dynamic";
type CountRow = { _id: string; count: number };
type TopPageRow = { _id: string; views: number };

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const period = new URL(request.url).searchParams.get("period") || "monthly";
  if (!["daily", "weekly", "monthly", "quarterly", "annual", "30days"].includes(period)) return NextResponse.json({ error: "Unsupported reporting period." }, { status: 400 });
  const { from, to } = utcRange(period);
  const db = await getDatabase();
  await ensureAnalyticsIndexes(db);
  const [events, visitors, sessions, orders, ledger, topPages] = await Promise.all([
    db.collection("marketplace_analytics_events").aggregate<CountRow>([{ $match: { createdAt: { $gte: from, $lte: to } } }, { $group: { _id: "$event", count: { $sum: 1 } } }]).toArray(),
    db.collection("marketplace_analytics_events").distinct("visitorKey", { createdAt: { $gte: from, $lte: to } }),
    db.collection("marketplace_analytics_events").distinct("sessionKey", { createdAt: { $gte: from, $lte: to }, sessionKey: { $ne: null } }),
    db.collection("orders").countDocuments({ createdAt: { $gte: from, $lte: to }, status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] } }),
    db.collection("financial_ledger").aggregate<{ gross: number; platformFee: number }>([{ $match: { createdAt: { $gte: from, $lte: to }, type: "sale" } }, { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" } } }]).toArray(),
    db.collection("marketplace_analytics_events").aggregate<TopPageRow>([{ $match: { createdAt: { $gte: from, $lte: to }, event: "page_view" } }, { $group: { _id: "$path", views: { $sum: 1 } } }, { $sort: { views: -1 } }, { $limit: 10 }]).toArray()
  ]);
  const map = Object.fromEntries(events.map(row => [row._id, row.count]));
  const report = {
    reportId: makeReportId(), title: "Kejetia Market " + period + " analytics report", period,
    from, to, createdAt: new Date(), createdBy: admin.email, status: "generated",
    metrics: { consentedUniqueVisitors: visitors.length, sessions: sessions.length, pageViews: map.page_view || 0, productViews: map.product_view || 0, internalSearches: map.search || 0, cartAdds: map.add_to_cart || 0, checkoutStarts: map.begin_checkout || 0, trackedPurchases: map.purchase || 0, paidOrders: orders, grossSalesGhs: Number(ledger[0]?.gross || 0), platformFeesGhs: Number(ledger[0]?.platformFee || 0) },
    topPages: topPages.map(row => ({ path: row._id, views: row.views })),
    caveat: "Visitor metrics include only analytics events recorded after consent. Paid order and financial totals come from marketplace records. Cart and checkout metrics are legacy historical signals, not active funnel events for the open marketplace. Direct buyer–seller transactions are not represented in platform paid-order totals."
  };

  // Persist the report and its audit event atomically: never leave a generated
  // report without its corresponding privileged-action record.
  const client = await getMongoClient();
  const session = client.startSession();
  let insertedId;
  try {
    insertedId = await session.withTransaction(async () => {
      const inserted = await db.collection("marketplace_analytics_reports").insertOne(report, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "analytics_report_generated",
        targetType: "analytics_report",
        targetId: inserted.insertedId,
        period,
        reportId: report.reportId,
        createdAt: new Date()
      }, { session });
      return inserted.insertedId;
    });
  } finally {
    await session.endSession();
  }
  if (!insertedId) return NextResponse.json({ error: "The report could not be committed with its audit record." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ...report, _id: insertedId }, { headers: { "Cache-Control": "no-store" } });
}
