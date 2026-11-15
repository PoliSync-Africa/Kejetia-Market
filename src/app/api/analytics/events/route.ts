import { NextResponse } from "next/server";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getDatabase } from "@/lib/mongodb";
import { ensureAnalyticsIndexes, hashIdentifier, safeEventName } from "@/lib/marketplace-analytics";
import { normalizeAnalyticsPublicPath } from "@/lib/analytics-path-policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (origin && expectedOrigin) {
    try {
      if (new URL(origin).origin !== new URL(expectedOrigin).origin) return NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    } catch { return NextResponse.json({ error: "Analytics is not configured for this origin." }, { status: 403 }); }
  }
  let body: Record<string, unknown>;
  try {
    const length = Number(request.headers.get("content-length") || "0");
    if (length > 4096) return NextResponse.json({ error: "Event payload too large." }, { status: 413 });
    const raw = await request.text();
    if (raw.length > 4096) return NextResponse.json({ error: "Event payload too large." }, { status: 413 });
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Provide a valid analytics event." }, { status: 400 }); }
  if (body.consent !== true) return NextResponse.json({ accepted: false, reason: "consent_required" }, { status: 202, headers: { "Cache-Control": "no-store" } });
  const event = safeEventName(body.event);
  if (!event) return NextResponse.json({ error: "Unsupported event." }, { status: 400 });
  const visitorId = typeof body.visitorId === "string" && /^[a-zA-Z0-9_-]{16,80}$/.test(body.visitorId) ? body.visitorId : null;
  if (!visitorId) return NextResponse.json({ error: "A valid anonymous visitor key is required." }, { status: 400 });
  const normalizedPath = normalizeAnalyticsPublicPath(body.path);
  // Private route views must never enter the analytics collection. Non-page events
  // from checkout/confirmation flows retain only a neutral path, not a private route.
  if (!normalizedPath && event === "page_view") {
    return NextResponse.json({ accepted: false, reason: "private_or_invalid_path" }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }
  const sessionId = typeof body.sessionId === "string" && /^[a-zA-Z0-9_-]{16,80}$/.test(body.sessionId) ? body.sessionId : null;
  const db = await getDatabase();
  const allowed = await consumeAuthRateLimit(db, "marketplace-analytics-event:" + hashIdentifier(visitorId), 120, 15 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Analytics event rate limit exceeded." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } });
  await ensureAnalyticsIndexes(db);
  await db.collection("marketplace_analytics_events").insertOne({
    event, path: normalizedPath || "/", visitorKey: hashIdentifier(visitorId),
    sessionKey: sessionId ? hashIdentifier(sessionId) : null,
    category: typeof body.category === "string" ? body.category.slice(0, 60) : undefined,
    source: typeof body.source === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(body.source) ? body.source : "direct",
    deviceClass: body.deviceClass === "mobile" || body.deviceClass === "tablet" ? body.deviceClass : "desktop_or_unknown",
    createdAt: new Date()
  });
  return NextResponse.json({ accepted: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
}
