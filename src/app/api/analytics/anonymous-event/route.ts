import { NextResponse } from "next/server";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getDatabase } from "@/lib/mongodb";
import { safeEventName } from "@/lib/marketplace-analytics";
import { normalizeAnalyticsPublicPath } from "@/lib/analytics-path-policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (origin && expectedOrigin) {
    try {
      if (new URL(origin).origin !== new URL(expectedOrigin).origin) return NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    } catch { return NextResponse.json({ error: "Analytics origin is invalid." }, { status: 403 }); }
  }
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return NextResponse.json({ error: "Event payload too large." }, { status: 413 });
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Provide a valid anonymous event." }, { status: 400 }); }
  if (body.anonymous !== true) return NextResponse.json({ accepted: false }, { status: 202, headers: { "Cache-Control": "no-store" } });
  const event = safeEventName(body.event);
  const path = normalizeAnalyticsPublicPath(body.path);
  if (!event || !path || !["page_view", "product_view", "search", "contact_click"].includes(event)) {
    return NextResponse.json({ accepted: false, reason: "unsupported_or_private_event" }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }
  const db = await getDatabase();
  const day = new Date().toISOString().slice(0, 10);
  const bucket = [day, event, path].join(":");
  const allowed = await consumeAuthRateLimit(db, "anonymous-marketplace-analytics:" + bucket, 20000, 24 * 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ accepted: false, reason: "aggregate_limit_reached" }, { status: 202, headers: { "Cache-Control": "no-store" } });
  const width = Number(body.width);
  const deviceClass = width > 0 && width < 640 ? "mobile" : width >= 640 && width < 1024 ? "tablet" : "desktop_or_unknown";
  const source = typeof body.source === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(body.source) ? body.source : "direct";
  await db.collection("marketplace_analytics_events").insertOne({
    event, path, visitorKey: null, sessionKey: null, source, deviceClass,
    measurementMode: "anonymous_aggregate", createdAt: new Date()
  });
  return NextResponse.json({ accepted: true, anonymous: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
}
