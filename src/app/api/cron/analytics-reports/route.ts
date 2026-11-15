import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { ensureAnalyticsIndexes, makeReportId } from "@/lib/marketplace-analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
type CountRow = { _id: string; count: number };

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const a = Buffer.from(secret), b = Buffer.from(supplied.slice(7).trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Scheduled reporting is not configured." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let period = "daily";
  try {
    const body = await request.json();
    if (["daily", "weekly", "monthly", "quarterly", "annual"].includes(body?.period)) period = body.period;
  } catch { /* Default to daily. */ }
  const now = new Date();
  let from: Date;
  let to: Date;
  if (period === "daily") {
    from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
    to = new Date(from.getTime() + 24 * 60 * 60 * 1000 - 1);
  } else if (period === "weekly") {
    const currentMonday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    currentMonday.setUTCDate(currentMonday.getUTCDate() - ((currentMonday.getUTCDay() + 6) % 7));
    to = new Date(currentMonday.getTime() - 1);
    from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000 + 1);
  } else if (period === "monthly") {
    to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1);
    from = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  } else if (period === "quarterly") {
    const currentQuarterMonth = Math.floor(now.getUTCMonth() / 3) * 3;
    to = new Date(Date.UTC(now.getUTCFullYear(), currentQuarterMonth, 1) - 1);
    from = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 2, 1));
  } else {
    to = new Date(Date.UTC(now.getUTCFullYear(), 0, 1) - 1);
    from = new Date(Date.UTC(to.getUTCFullYear(), 0, 1));
  }
  const db = await getDatabase();
  await ensureAnalyticsIndexes(db);
  const existing = await db.collection("marketplace_analytics_reports").findOne({ period, from, to, generatedBySchedule: true });
  if (existing) return NextResponse.json({ ok: true, created: false, reportId: existing.reportId }, { headers: { "Cache-Control": "no-store" } });
  const [events, visitors, sessions, orders, ledger] = await Promise.all([
    db.collection("marketplace_analytics_events").aggregate<CountRow>([{ $match: { createdAt: { $gte: from, $lte: to } } }, { $group: { _id: "$event", count: { $sum: 1 } } }]).toArray(),
    db.collection("marketplace_analytics_events").distinct("visitorKey", { createdAt: { $gte: from, $lte: to } }),
    db.collection("marketplace_analytics_events").distinct("sessionKey", { createdAt: { $gte: from, $lte: to }, sessionKey: { $ne: null } }),
    db.collection("orders").countDocuments({ createdAt: { $gte: from, $lte: to }, status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] } }),
    db.collection("financial_ledger").aggregate<{ gross: number; platformFee: number }>([{ $match: { createdAt: { $gte: from, $lte: to }, type: "sale" } }, { $group: { _id: null, gross: { $sum: "$gross" }, platformFee: { $sum: "$platformFee" } } }]).toArray()
  ]);
  const map = Object.fromEntries(events.map(row => [row._id, row.count]));
  const reportId = makeReportId();
  await db.collection("marketplace_analytics_reports").insertOne({
    reportId, title: "Kejetia Market " + period + " scheduled analytics report", period, from, to,
    createdAt: new Date(), createdBy: "scheduled-job", generatedBySchedule: true, status: "generated",
    metrics: { consentedUniqueVisitors: visitors.length, sessions: sessions.length, pageViews: map.page_view || 0, productViews: map.product_view || 0, internalSearches: map.search || 0, cartAdds: map.add_to_cart || 0, checkoutStarts: map.begin_checkout || 0, trackedPurchases: map.purchase || 0, paidOrders: orders, grossSalesGhs: Number(ledger[0]?.gross || 0), platformFeesGhs: Number(ledger[0]?.platformFee || 0) },
    caveat: "Visitor metrics include only consented analytics events. Marketplace figures are from database records. This job stores a report snapshot; email delivery must be separately configured."
  });
  return NextResponse.json({ ok: true, created: true, reportId, period, from: from.toISOString(), to: to.toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
