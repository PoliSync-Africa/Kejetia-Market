import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { normalizeTrackedPublicPath } from "@/lib/site-analytics-policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let indexesReady: Promise<void> | null = null;

async function ensureAnalyticsIndexes() {
  if (!indexesReady) {
    const db = await getDatabase();
    indexesReady = Promise.all([
      db.collection("site_analytics_events").createIndex(
        { eventId: 1 },
        { unique: true, name: "uniq_site_analytics_event_id" },
      ),
      db.collection("site_analytics_events").createIndex(
        { createdAt: 1 },
        { expireAfterSeconds: 90 * 24 * 60 * 60, name: "ttl_site_analytics_events_90_days" },
      ),
      db.collection("site_analytics_daily_visitors").createIndex(
        { dayVisitorKey: 1 },
        { unique: true, name: "uniq_site_analytics_daily_visitor" },
      ),
      db.collection("site_analytics_daily_visitors").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ttl_site_analytics_daily_visitors" },
      ),
      db.collection("site_analytics_daily").createIndex(
        { date: 1 },
        { unique: true, name: "uniq_site_analytics_daily_date" },
      ),
      db.collection("site_analytics_page_daily").createIndex(
        { date: 1, path: 1 },
        { unique: true, name: "uniq_site_analytics_page_daily" },
      ),
      db.collection("site_analytics_page_daily").createIndex(
        { date: 1, pageViews: -1 },
        { name: "site_analytics_page_daily_date_views" },
      ),
    ]).then(() => undefined).catch(error => {
      indexesReady = null;
      throw error;
    });
  }
  await indexesReady;
}

function errorCode(error: unknown): number {
  return error && typeof error === "object" && "code" in error ? Number(error.code) : 0;
}

function safeReferrerHost(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 253) return null;
  const host = value.trim().toLocaleLowerCase("en-US").replace(/\.$/, "");
  if (!host || !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) || host.includes("..")) return null;
  if (host === "kejetiaonlinemall.com" || host === "www.kejetiaonlinemall.com") return null;
  return host;
}

export async function POST(request: Request) {
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsed.kind !== "ok") {
    return NextResponse.json({ error: "Invalid analytics event." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const body = parsed.value;
  // Respect opt-in at both ends. A browser without analytics consent is not recorded.
  if (body.analyticsConsent !== true) {
    return NextResponse.json({ ok: true, skipped: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId : "";
  const visitorId = typeof body.visitorId === "string" ? body.visitorId : "";
  const path = typeof body.path === "string" ? normalizeTrackedPublicPath(body.path) : null;
  const device = body.device === "mobile" || body.device === "tablet" || body.device === "desktop" ? body.device : "unknown";
  const referrerHost = safeReferrerHost(body.referrerHost);
  if (!SESSION_ID_PATTERN.test(eventId) || !SESSION_ID_PATTERN.test(visitorId) || !path) {
    return NextResponse.json({ error: "Invalid analytics event." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const rateLimit = await consumeAiRateLimit(request, "privacy-aware-site-analytics", 300, 60 * 60 * 1000).catch(() => null);
  if (!rateLimit) {
    return NextResponse.json({ error: "Visitor measurement is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Visitor measurement rate limit reached." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(rateLimit.retryAfterSeconds) } });
  }

  try {
    await ensureAnalyticsIndexes();
    const db = await getDatabase();
    const client = await getMongoClient();
    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    const visitorHash = createHash("sha256").update(visitorId).digest("hex");
    const dayVisitorKey = createHash("sha256").update(date + ":" + visitorHash).digest("hex");
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        await db.collection("site_analytics_events").insertOne({
          eventId,
          visitorHash,
          date,
          path,
          device,
          referrerHost,
          createdAt: now,
        }, { session });

        const visitorResult = await db.collection("site_analytics_daily_visitors").updateOne(
          { dayVisitorKey },
          { $setOnInsert: { dayVisitorKey, date, expiresAt: new Date(now.getTime() + 120 * 24 * 60 * 60 * 1000) } },
          { upsert: true, session },
        );

        await db.collection("site_analytics_daily").updateOne(
          { date },
          {
            $inc: { pageViews: 1, uniqueVisitors: visitorResult.upsertedCount === 1 ? 1 : 0 },
            $set: { updatedAt: now },
            $setOnInsert: { date },
          },
          { upsert: true, session },
        );
        await db.collection("site_analytics_page_daily").updateOne(
          { date, path },
          { $inc: { pageViews: 1 }, $set: { updatedAt: now }, $setOnInsert: { date, path } },
          { upsert: true, session },
        );
      });
    } finally {
      await session.endSession();
    }

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (errorCode(error) === 11000) {
      return NextResponse.json({ ok: true, duplicate: true }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Visitor measurement could not be recorded." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
