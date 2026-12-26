import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  }

  const sellerId = user._id.toString();
  const sellerIds = ObjectId.isValid(sellerId) ? [sellerId, new ObjectId(sellerId)] : [sellerId];
  const db = await getDatabase();
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 11);
  since.setUTCDate(1);
  since.setUTCHours(0, 0, 0, 0);

  const rows = await db.collection("orders").aggregate<{
    orderId: ObjectId;
    createdAt?: Date;
    productId?: string;
    productName: string;
    quantity: number;
    gross: number;
  }>([
    { $match: {
      "payment.status": "paid",
      currency: "GHS",
      status: { $nin: ["cancelled", "refunded"] },
      "items.sellerId": { $in: sellerIds }
    } },
    { $unwind: "$items" },
    { $match: { "items.sellerId": { $in: sellerIds } } },
    { $project: {
      orderId: "$_id",
      createdAt: 1,
      productId: { $toString: "$items.productId" },
      productName: { $ifNull: ["$items.name", "Product"] },
      quantity: { $convert: { input: "$items.quantity", to: "double", onError: 0, onNull: 0 } },
      unitPrice: { $convert: { input: "$items.unitPrice", to: "double", onError: 0, onNull: 0 } }
    } },
    { $project: {
      orderId: 1, createdAt: 1, productId: 1, productName: 1, quantity: 1,
      gross: { $multiply: ["$quantity", "$unitPrice"] }
    } },
    { $match: { createdAt: { $gte: since } } }
  ]).toArray();

  const productMap = new Map<string, { productId: string; productName: string; unitsSold: number; grossSales: number; orderIds: Set<string> }>();
  const monthMap = new Map<string, { month: string; grossSales: number; unitsSold: number; orderIds: Set<string> }>();
  const allOrders = new Set<string>();
  let grossSales = 0;
  let unitsSold = 0;

  for (const row of rows) {
    const orderId = row.orderId.toString();
    const quantity = Number.isFinite(row.quantity) && row.quantity > 0 ? row.quantity : 0;
    const gross = Number.isFinite(row.gross) && row.gross > 0 ? row.gross : 0;
    grossSales += gross;
    unitsSold += quantity;
    allOrders.add(orderId);

    const productId = String(row.productId || row.productName);
    const product = productMap.get(productId) || {
      productId, productName: String(row.productName || "Product"),
      unitsSold: 0, grossSales: 0, orderIds: new Set<string>()
    };
    product.unitsSold += quantity;
    product.grossSales += gross;
    product.orderIds.add(orderId);
    productMap.set(productId, product);

    const date = row.createdAt ? new Date(row.createdAt) : null;
    if (date && !Number.isNaN(date.getTime())) {
      const monthKey = date.toISOString().slice(0, 7);
      const month = monthMap.get(monthKey) || { month: monthKey, grossSales: 0, unitsSold: 0, orderIds: new Set<string>() };
      month.grossSales += gross;
      month.unitsSold += quantity;
      month.orderIds.add(orderId);
      monthMap.set(monthKey, month);
    }
  }

  const round = (value: number) => Math.round(value * 100) / 100;
  const products = [...productMap.values()]
    .map(({ orderIds, ...item }) => ({ ...item, orderCount: orderIds.size, grossSales: round(item.grossSales) }))
    .sort((a, b) => b.grossSales - a.grossSales)
    .slice(0, 10);
  const monthly = [...monthMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(({ orderIds, ...item }) => ({ ...item, orderCount: orderIds.size, grossSales: round(item.grossSales) }));

  const metricNow = new Date();
  const today = new Date(metricNow);
  today.setUTCHours(0, 0, 0, 0);
  const from7 = new Date(today); from7.setUTCDate(from7.getUTCDate() - 6);
  const from30 = new Date(today); from30.setUTCDate(from30.getUTCDate() - 29);
  const from90 = new Date(today); from90.setUTCDate(from90.getUTCDate() - 89);
  const listingMetrics = db.collection("vendor_listing_daily_metrics");
  type MetricTotals = { views: number; callClicks: number; whatsappClicks: number; messageClicks: number };
  type MetricPeriod = MetricTotals & { totalContactClicks: number };
  const zeroTotals = (): MetricTotals => ({ views: 0, callClicks: 0, whatsappClicks: 0, messageClicks: 0 });
  const totalContactClicks = (value: MetricTotals) => value.callClicks + value.whatsappClicks + value.messageClicks;
  const readPeriod = async (from: Date): Promise<MetricPeriod> => {
    const rows = await listingMetrics.aggregate<MetricTotals & { _id: null }>([
      { $match: { sellerId, day: { $gte: from, $lte: today } } },
      { $group: {
        _id: null,
        views: { $sum: "$views" },
        callClicks: { $sum: "$callClicks" },
        whatsappClicks: { $sum: "$whatsappClicks" },
        messageClicks: { $sum: "$messageClicks" },
      } },
    ]).toArray();
    const row = rows[0] || zeroTotals();
    const totals = {
      views: Number(row.views) || 0,
      callClicks: Number(row.callClicks) || 0,
      whatsappClicks: Number(row.whatsappClicks) || 0,
      messageClicks: Number(row.messageClicks) || 0,
    };
    return { ...totals, totalContactClicks: totalContactClicks(totals) };
  };
  const [leads7d, leads30d, leads90d, byProductRows, dailyRows] = await Promise.all([
    readPeriod(from7),
    readPeriod(from30),
    readPeriod(from90),
    listingMetrics.aggregate<MetricTotals & { _id: string }>([
      { $match: { sellerId, day: { $gte: from30, $lte: today } } },
      { $group: {
        _id: "$productId",
        views: { $sum: "$views" },
        callClicks: { $sum: "$callClicks" },
        whatsappClicks: { $sum: "$whatsappClicks" },
        messageClicks: { $sum: "$messageClicks" },
      } },
      { $sort: { views: -1, _id: 1 } },
      { $limit: 20 },
    ]).toArray(),
    listingMetrics.aggregate<MetricTotals & { _id: Date }>([
      { $match: { sellerId, day: { $gte: from90, $lte: today } } },
      { $group: {
        _id: "$day",
        views: { $sum: "$views" },
        callClicks: { $sum: "$callClicks" },
        whatsappClicks: { $sum: "$whatsappClicks" },
        messageClicks: { $sum: "$messageClicks" },
      } },
      { $sort: { _id: 1 } },
    ]).toArray(),
  ]);
  const metricProductIds = byProductRows.map(row => row._id).filter(id => ObjectId.isValid(id));
  const metricProducts = metricProductIds.length
    ? await db.collection("products").find(
      { _id: { $in: metricProductIds.map(id => new ObjectId(id)) }, sellerId: { $in: sellerIds } },
      { projection: { _id: 1, name: 1 } },
    ).toArray()
    : [];
  const metricProductNames = new Map(metricProducts.map(product => [product._id.toString(), String(product.name || "Listing")]));
  const byProduct = byProductRows.map(row => {
    const totals = {
      views: Number(row.views) || 0,
      callClicks: Number(row.callClicks) || 0,
      whatsappClicks: Number(row.whatsappClicks) || 0,
      messageClicks: Number(row.messageClicks) || 0,
    };
    const contacts = totalContactClicks(totals);
    return {
      productId: row._id,
      productName: metricProductNames.get(row._id) || "Listing no longer available",
      ...totals,
      totalContactClicks: contacts,
      contactRate: totals.views > 0 ? Math.round((contacts / totals.views) * 10000) / 10000 : 0,
    };
  });
  const dailyByDate = new Map(dailyRows.map(row => [new Date(row._id).toISOString().slice(0, 10), {
    views: Number(row.views) || 0,
    callClicks: Number(row.callClicks) || 0,
    whatsappClicks: Number(row.whatsappClicks) || 0,
    messageClicks: Number(row.messageClicks) || 0,
  }]));
  const daily: Array<{ day: string; views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number }> = [];
  for (let offset = 89; offset >= 0; offset--) {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - offset);
    const key = day.toISOString().slice(0, 10);
    const totals = dailyByDate.get(key) || zeroTotals();
    daily.push({ day: key, ...totals, totalContactClicks: totalContactClicks(totals) });
  }

  return NextResponse.json({
    currency: "GHS",
    period: { from: since.toISOString(), to: new Date().toISOString() },
    summary: { grossSales: round(grossSales), unitsSold, paidOrders: allOrders.size },
    leads: {
      note: "Consented views and contact actions only. Visitors who decline analytics cookies are not counted; contact actions may exceed views because a visitor can use more than one channel.",
      periods: { "7d": leads7d, "30d": leads30d, "90d": leads90d },
      byProduct,
      daily,
    },
    topProducts: products,
    monthly,
    note: "Sales are based on verified paid orders for your products only, for the most recent 12-month period. Gross sales are not seller net proceeds or payout amounts."
  }, { headers: { "Cache-Control": "no-store" } });
}
