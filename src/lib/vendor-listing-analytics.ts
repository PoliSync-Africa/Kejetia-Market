import { createHash } from "node:crypto";
import { ObjectId, type Db } from "mongodb";

export const LISTING_METRIC_EVENTS = {
  view: "views",
  call: "callClicks",
  whatsapp: "whatsappClicks",
  message: "messageClicks",
} as const;

export type ListingMetricEvent = keyof typeof LISTING_METRIC_EVENTS;
export type ListingMetricCounter = typeof LISTING_METRIC_EVENTS[ListingMetricEvent];

export function normalizeListingMetricEvent(value: unknown): ListingMetricCounter | null {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(LISTING_METRIC_EVENTS, value)
    ? LISTING_METRIC_EVENTS[value as ListingMetricEvent]
    : null;
}

export function utcDayStart(value = new Date()): Date {
  const day = new Date(value);
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

/** Stable opaque key; the dedup collection TTL limits repeat actions without storing visitor history. */
export function makeListingDedupKey(visitorKey: string, productId: string, event: ListingMetricEvent): string {
  return createHash("sha256").update([visitorKey, productId, event].join(":")).digest("hex");
}

const indexPromises = new WeakMap<object, Map<string, Promise<void>>>();

export async function ensureVendorListingMetricIndexes(db: Db) {
  const owner = (db.client ?? db) as object;
  let byDatabase = indexPromises.get(owner);
  if (!byDatabase) {
    byDatabase = new Map<string, Promise<void>>();
    indexPromises.set(owner, byDatabase);
  }
  let pending = byDatabase.get(db.databaseName);
  if (!pending) {
    const cache = byDatabase;
    const name = db.databaseName;
    pending = Promise.all([
      db.collection("vendor_listing_daily_metrics").createIndex(
        { sellerId: 1, day: -1 },
        { name: "vendor_listing_metrics_seller_day" },
      ),
      db.collection("vendor_listing_daily_metrics").createIndex(
        { productId: 1, day: 1 },
        { unique: true, name: "vendor_listing_metrics_product_day_unique" },
      ),
      db.collection("vendor_listing_daily_metrics").createIndex(
        { day: 1 },
        { expireAfterSeconds: 60 * 60 * 24 * 400, name: "ttl_vendor_listing_metrics_400d" },
      ),
      db.collection("vendor_listing_metric_dedup").createIndex(
        { eventKey: 1 },
        { unique: true, name: "vendor_listing_metric_dedup_key_unique" },
      ),
      db.collection("vendor_listing_metric_dedup").createIndex(
        { createdAt: 1 },
        { expireAfterSeconds: 60 * 10, name: "ttl_vendor_listing_metric_dedup_10m" },
      ),
    ]).then(() => undefined).catch(error => {
      cache.delete(name);
      throw error;
    });
    byDatabase.set(name, pending);
  }
  await pending;
}

export async function getVendorListingLeads(db: Db, sellerId: string, sellerIds: Array<string | ObjectId>, now = new Date()) {
  const today = utcDayStart(now);
  const from7 = new Date(today); from7.setUTCDate(from7.getUTCDate() - 6);
  const from30 = new Date(today); from30.setUTCDate(from30.getUTCDate() - 29);
  const from90 = new Date(today); from90.setUTCDate(from90.getUTCDate() - 89);
  const metrics = db.collection("vendor_listing_daily_metrics");
  type Totals = { views: number; callClicks: number; whatsappClicks: number; messageClicks: number };
  type Period = Totals & { totalContactClicks: number };
  const zero = (): Totals => ({ views: 0, callClicks: 0, whatsappClicks: 0, messageClicks: 0 });
  const contacts = (value: Totals) => value.callClicks + value.whatsappClicks + value.messageClicks;
  const readPeriod = async (from: Date): Promise<Period> => {
    const rows = await metrics.aggregate<Totals & { _id: null }>([
      { $match: { sellerId, day: { $gte: from, $lte: today } } },
      { $group: {
        _id: null,
        views: { $sum: "$views" },
        callClicks: { $sum: "$callClicks" },
        whatsappClicks: { $sum: "$whatsappClicks" },
        messageClicks: { $sum: "$messageClicks" },
      } },
    ]).toArray();
    const row = rows[0] || zero();
    const totals = {
      views: Number(row.views) || 0,
      callClicks: Number(row.callClicks) || 0,
      whatsappClicks: Number(row.whatsappClicks) || 0,
      messageClicks: Number(row.messageClicks) || 0,
    };
    return { ...totals, totalContactClicks: contacts(totals) };
  };
  const [leads7d, leads30d, leads90d, byProductRows, dailyRows] = await Promise.all([
    readPeriod(from7),
    readPeriod(from30),
    readPeriod(from90),
    metrics.aggregate<Totals & { _id: string }>([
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
    metrics.aggregate<Totals & { _id: Date }>([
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
  const metricProductIds = byProductRows.map(row => row._id).filter(id => /^[a-f0-9]{24}$/i.test(id));
  const metricProducts = metricProductIds.length
    ? await db.collection("products").find(
      { _id: { $in: metricProductIds.map(id => new ObjectId(id)) }, sellerId: { $in: sellerIds } },
      { projection: { _id: 1, name: 1 } },
    ).toArray()
    : [];
  const productNames = new Map<string, string>(metricProducts.map(product => [product._id.toString(), String(product.name || "Listing")] as const));
  const byProduct = byProductRows.map(row => {
    const totals = {
      views: Number(row.views) || 0,
      callClicks: Number(row.callClicks) || 0,
      whatsappClicks: Number(row.whatsappClicks) || 0,
      messageClicks: Number(row.messageClicks) || 0,
    };
    const totalContactClicks = contacts(totals);
    return {
      productId: row._id,
      productName: productNames.get(row._id) || "Listing no longer available",
      ...totals,
      totalContactClicks,
      contactRate: totals.views > 0 ? Math.round((totalContactClicks / totals.views) * 10000) / 10000 : 0,
    };
  });
  const dailyByDate = new Map<string, Totals>(dailyRows.map(row => [new Date(row._id).toISOString().slice(0, 10), {
    views: Number(row.views) || 0,
    callClicks: Number(row.callClicks) || 0,
    whatsappClicks: Number(row.whatsappClicks) || 0,
    messageClicks: Number(row.messageClicks) || 0,
  }] as const));
  const daily: Array<{ day: string; views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number }> = [];
  for (let offset = 89; offset >= 0; offset--) {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - offset);
    const key = day.toISOString().slice(0, 10);
    const totals = dailyByDate.get(key) || zero();
    daily.push({ day: key, ...totals, totalContactClicks: contacts(totals) });
  }
  return {
    note: "Daily listing totals include consented and cookieless aggregate views and contact actions. No visitor or session identifiers are stored for cookieless events; contact actions may exceed views because a visitor can use more than one channel.",
    periods: { "7d": leads7d, "30d": leads30d, "90d": leads90d },
    byProduct,
    daily,
  };
}
