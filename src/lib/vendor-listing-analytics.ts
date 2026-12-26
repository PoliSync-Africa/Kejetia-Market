import { createHash } from "node:crypto";
import type { Db } from "mongodb";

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

/** Five-minute buckets cap refresh/tap inflation without storing visitor-level history. */
export function makeListingDedupKey(visitorKey: string, productId: string, event: ListingMetricEvent, nowMs = Date.now()): string {
  const bucket = Math.floor(nowMs / (5 * 60 * 1000));
  return createHash("sha256").update([visitorKey, productId, event, bucket].join(":")).digest("hex");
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
