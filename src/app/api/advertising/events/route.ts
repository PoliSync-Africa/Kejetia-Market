import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getDatabase } from "@/lib/mongodb";
import { hashIdentifier } from "@/lib/marketplace-analytics";
import { LIVE_AD_STATUSES } from "@/lib/advertising-rules.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (!expectedOrigin) {
    return NextResponse.json({ error: "Advertising measurement is not configured." }, { status: 503, headers: noStore });
  }
  if (!origin) {
    return NextResponse.json({ error: "Origin header is required." }, { status: 403, headers: noStore });
  }
  try {
    if (new URL(origin).origin !== new URL(expectedOrigin).origin) {
      return NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: noStore });
    }
  } catch {
    return NextResponse.json({ error: "Advertising measurement is not configured for this origin." }, { status: 403, headers: noStore });
  }

  let body: Record<string, unknown>;
  try {
    const length = Number(request.headers.get("content-length") || "0");
    if (length > 2048) return NextResponse.json({ error: "Event payload too large." }, { status: 413, headers: noStore });
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 2048) return NextResponse.json({ error: "Event payload too large." }, { status: 413, headers: noStore });
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Provide a valid advertising event." }, { status: 400, headers: noStore });
  }

  if (body.consent !== true) return NextResponse.json({ accepted: false, reason: "consent_required" }, { status: 202, headers: noStore });
  const campaignId = typeof body.campaignId === "string" ? body.campaignId : "";
  const eventType = body.event;
  const visitorId = typeof body.visitorId === "string" && /^[a-zA-Z0-9_-]{16,80}$/.test(body.visitorId) ? body.visitorId : "";
  if (
    !ObjectId.isValid(campaignId) ||
    typeof eventType !== "string" ||
    !["impression", "click"].includes(eventType) ||
    !visitorId
  ) {
    return NextResponse.json({ error: "Provide a valid campaign, event type, and anonymous visitor key." }, { status: 400, headers: noStore });
  }

  const db = await getDatabase();
  const visitorKey = hashIdentifier(visitorId);
  const rateLimitWindowMs = 15 * 60 * 1000;

  // Clicks have a tighter ceiling than impressions because bursts of clicks are
  // a stronger invalid-traffic signal. Keys use only the server-side visitor hash.
  if (eventType === "click") {
    const clickAllowed = await consumeAuthRateLimit(
      db,
      "advertising-click-measurement:" + visitorKey,
      20,
      rateLimitWindowMs
    );
    if (!clickAllowed) {
      return NextResponse.json(
        { error: "Advertising click rate limit exceeded." },
        { status: 429, headers: { ...noStore, "Retry-After": "900" } }
      );
    }
  }

  const allowed = await consumeAuthRateLimit(
    db,
    "advertising-measurement:" + visitorKey,
    120,
    rateLimitWindowMs
  );
  if (!allowed) return NextResponse.json({ error: "Advertising event rate limit exceeded." }, { status: 429, headers: { ...noStore, "Retry-After": "900" } });

  const now = new Date();
  const campaign = await db.collection("advertising_campaigns").findOne({
    _id: new ObjectId(campaignId),
    // Same statuses as the public feed, so every promotion that shows can be measured.
    status: { $in: [...LIVE_AD_STATUSES] },
    billingStatus: { $in: ["paid", "admin_comped"] },
    pricingApprovedAt: { $exists: true, $ne: null },
    startAt: { $lte: now },
    endAt: { $gt: now }
  }, { projection: { _id: 1, placement: 1 } });
  if (!campaign) return NextResponse.json({ accepted: false, reason: "campaign_not_active" }, { status: 202, headers: noStore });

  // One consented, anonymous unique event per visitor, campaign, event type, and UTC day.
  // The deterministic document ID provides atomic deduplication without storing IPs or raw visitor identifiers.
  const day = now.toISOString().slice(0, 10);
  const eventId = hashIdentifier([campaign._id.toString(), eventType, visitorKey, day].join(":"));
  const record = {
    _id: eventId,
    campaignId: campaign._id,
    eventType,
    visitorKey,
    day,
    placement: typeof campaign.placement === "string" ? campaign.placement : "unknown",
    createdAt: now
  };
  try {
    const result = await db.collection<{ _id: string; campaignId: ObjectId; eventType: string; visitorKey: string; day: string; placement: string; createdAt: Date }>("advertising_campaign_events").updateOne(
      { _id: eventId },
      { $setOnInsert: record },
      { upsert: true }
    );
    return NextResponse.json({ accepted: true, deduplicated: result.upsertedCount === 0 }, { status: 202, headers: noStore });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ accepted: true, deduplicated: true }, { status: 202, headers: noStore });
    }
    throw error;
  }
}
