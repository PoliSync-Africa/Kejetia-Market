import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { getVendorListingLeads } from "@/lib/vendor-listing-analytics";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role === "staff" || user.sellerStatus === "suspended") {
    return NextResponse.json({ error: "Analytics access is not available for this account." }, { status: 403 });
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

  const leads = await getVendorListingLeads(db, sellerId, sellerIds);

  return NextResponse.json({
    currency: "GHS",
    period: { from: since.toISOString(), to: new Date().toISOString() },
    summary: { grossSales: round(grossSales), unitsSold, paidOrders: allOrders.size },
    leads,
    topProducts: products,
    monthly,
    note: "Sales are based on verified paid orders for your products only, for the most recent 12-month period. Gross sales are not seller net proceeds or payout amounts."
  }, { headers: { "Cache-Control": "no-store" } });
}
