import { createHash, randomUUID } from "node:crypto";
import type { Db } from "mongodb";

export const ANALYTICS_EVENTS = ["page_view", "product_view", "search", "add_to_cart", "begin_checkout", "purchase", "sign_up"] as const;
export type AnalyticsEventName = typeof ANALYTICS_EVENTS[number];

export function safeAnalyticsPath(value: unknown): string {
  if (typeof value !== "string") return "/";
  try {
    const url = new URL(value, "https://kejetia.invalid");
    const path = url.pathname.slice(0, 180).replace(/\/{2,}/g, "/");
    return path.split("/").map(segment => {
      if (/^[a-f0-9]{24}$/i.test(segment) ||
          /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(segment) ||
          /^\d{6,}$/.test(segment) ||
          /^(order|ord|user|seller|product)[-_][a-z0-9-]{16,}$/i.test(segment)) return ":id";
      return segment.slice(0, 80);
    }).join("/") || "/";
  } catch { return "/"; }
}

export function safeEventName(value: unknown): AnalyticsEventName | null {
  return typeof value === "string" && (ANALYTICS_EVENTS as readonly string[]).includes(value) ? value as AnalyticsEventName : null;
}

export function utcRange(period: string, now = new Date()) {
  const to = new Date(now);
  to.setUTCHours(23, 59, 59, 999);
  const from = new Date(now);
  if (period === "daily") from.setUTCDate(from.getUTCDate());
  else if (period === "weekly") from.setUTCDate(from.getUTCDate() - 6);
  else if (period === "monthly") from.setUTCDate(1);
  else if (period === "quarterly") from.setUTCMonth(Math.floor(from.getUTCMonth() / 3) * 3, 1);
  else if (period === "annual") from.setUTCMonth(0, 1);
  else from.setUTCDate(from.getUTCDate() - 29);
  from.setUTCHours(0, 0, 0, 0);
  return { from, to, period };
}

export function hashIdentifier(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

let analyticsIndexesPromise: Promise<void> | null = null;

export async function ensureAnalyticsIndexes(db: Db) {
  if (!analyticsIndexesPromise) analyticsIndexesPromise = Promise.all([
    db.collection("marketplace_analytics_events").createIndex({ createdAt: -1 }, { name: "analytics_created_at" }),
    db.collection("marketplace_analytics_events").createIndex({ event: 1, createdAt: -1 }, { name: "analytics_event_created_at" }),
    db.collection("marketplace_analytics_events").createIndex({ visitorKey: 1, createdAt: -1 }, { name: "analytics_visitor_created_at" }),
    db.collection("marketplace_analytics_events").createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 400, name: "ttl_marketplace_analytics_events_400d" }),
    db.collection("marketplace_analytics_reports").createIndex({ period: 1, from: 1, to: 1 }, { name: "analytics_report_period_range" }),
    db.collection("marketplace_analytics_reports").createIndex({ createdAt: -1 }, { name: "analytics_reports_created_at" })
  ]).then(() => undefined).catch(error => { analyticsIndexesPromise = null; throw error; });
  await analyticsIndexesPromise;
}

export function makeReportId() { return randomUUID(); }
