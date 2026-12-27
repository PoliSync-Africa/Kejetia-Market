import { NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { validateCampaignCreativeUrl } from "@/lib/campaign-media";
import { readJsonBodyLimited } from "@/lib/request-body";
import { resolveCampaignCta } from "@/lib/advertising-cta";
import { quoteAdCampaign } from "@/lib/advertising-rules.mjs";
import { ADS_FROZEN_MESSAGE, isAdvertisingFrozen } from "@/lib/advertising-account";
import { normalizeTextAnimation } from "@/lib/kejetia-assist-rules.mjs";
import { recordBusinessEvent } from "@/lib/business-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const MAX_CAMPAIGN_REQUEST_BYTES = 22 * 1024 * 1024;

const valueText = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function validDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to create a campaign." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Only Customer or Vendor Accounts may manage Business Account advertising. Staff and Super Admin accounts must use their assigned administrative tools." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && contentLength > MAX_CAMPAIGN_REQUEST_BYTES) {
    return NextResponse.json({ error: "Campaign request must be 22 MB or smaller." }, { status: 413 });
  }

  const parsedBody = await readJsonBodyLimited(request, MAX_CAMPAIGN_REQUEST_BYTES);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.reason === "too_large" ? "Campaign request must be 22 MB or smaller." : "Provide valid campaign details." },
      { status: parsedBody.reason === "too_large" ? 413 : 400 }
    );
  }
  const body = parsedBody.value as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Provide valid campaign details." }, { status: 400 });
  }

  const db = await getDatabase();
  if (await isAdvertisingFrozen(db, user._id)) return NextResponse.json({ error: ADS_FROZEN_MESSAGE }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const application = await db.collection("advertiser_applications").findOne(
    { userId: user._id, status: { $in: ["pending", "approved"] } },
    { sort: { status: 1, createdAt: -1 } }
  );
  if (!application) return NextResponse.json({ error: "Submit a company application before submitting a campaign." }, { status: 403 });

  const name = valueText(body.name, 120);
  const placement = valueText(body.placement, 50);
  const objective = valueText(body.objective, 80);
  const creativeUrl = typeof body?.creativeUrl === "string" ? body.creativeUrl.trim() : "";
  const creativeText = valueText(body.creativeText, 180);
  const templateId = valueText(body.templateId, 40);
  const cta = await resolveCampaignCta(db, body, user._id.toString());
  if (!cta.ok) return NextResponse.json({ error: cta.error }, { status: 400 });
  const destinationUrl = cta.destinationUrl;
  let storedCreativeUrl = "";
  if (placement !== "top_strip") {
    const settings = await db.collection("platform_settings").findOne(({ _id: "advertising_template_settings" } as unknown as Filter<Document>));
    const availableTemplates = Array.isArray(settings?.templates) ? settings.templates : [
      { id: "hero-sale", enabled: true }, { id: "brand-spotlight", enabled: true }, { id: "seasonal-event", enabled: true }
    ];
    if (!templateId || !availableTemplates.some((item: { id?: string; enabled?: boolean }) => item.id === templateId && item.enabled !== false)) {
      return NextResponse.json({ error: "Choose a currently enabled promotional template and accept its final preview before submitting." }, { status: 400 });
    }
  }
  if (placement === "top_strip") {
    if (!creativeText) return NextResponse.json({ error: "Enter the text to display in the homepage top carousel." }, { status: 400 });
    if (creativeUrl) return NextResponse.json({ error: "The homepage top carousel supports text only." }, { status: 400 });
  } else {
    if (!creativeUrl) return NextResponse.json({ error: "Upload a campaign image before submitting." }, { status: 400 });
    const validatedUrl = validateCampaignCreativeUrl(creativeUrl, user._id.toString());
    if (!validatedUrl) {
      return NextResponse.json({ error: "Upload a campaign image with the secure image uploader before submitting." }, { status: 415, headers: { "Cache-Control": "no-store" } });
    }
    storedCreativeUrl = validatedUrl;
  }

  const startAt = validDate(body.startAt);
  const endAt = validDate(body.endAt);
  // The price comes from the approved rate card, never from the advertiser; a reviewer still approves it before payment.

  const placements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
  if (!name || !placements.includes(placement) || !objective || !startAt || !endAt || endAt <= startAt) {
    return NextResponse.json({ error: "Provide a campaign name, valid placement, objective and valid start/end dates." }, { status: 400 });
  }
  if (startAt.getTime() < Date.now() - 60_000) return NextResponse.json({ error: "Campaign start time cannot be in the past." }, { status: 400 });

  const quote = quoteAdCampaign(placement, startAt, endAt);
  const now = new Date();
  const result = await db.collection("advertising_campaigns").insertOne({
    advertiserApplicationId: application._id,
    advertiserUserId: user._id,
    businessName: application.businessName,
    name, placement, objective, templateId: placement === "top_strip" ? null : templateId, creativeUrl: storedCreativeUrl, creativeText, destinationUrl,
    ctaType: cta.ctaType, ctaTarget: cta.ctaTarget,
    // Animated text is for the top announcement bar only.
    textAnimation: placement === "top_strip" ? normalizeTextAnimation(body.textAnimation) : "none",
    startAt, endAt,
    budget: quote ? quote.amount : null,
    currency: "GHS",
    pricingApprovedAt: null,
    pricingApprovedBy: null,
    billingStatus: "not_configured",
    status: "pending_review",
    createdAt: now, updatedAt: now
  });
  await recordBusinessEvent(db, "promotion_submission", `promotion_submission:${result.insertedId.toString()}`, { placement, source: "planner", amount: quote ? quote.amount : undefined, assisted: body.aiAssisted === true, campaignId: result.insertedId.toString() });
  try {
    const notificationKey = `business-campaign-submitted:${result.insertedId.toString()}`;
    await db.collection("notifications").updateOne(
      { key: notificationKey },
      { $setOnInsert: { key: notificationKey, recipientId: user._id, type: "business_update", businessId: application._id.toString(), campaignId: result.insertedId.toString(), event: "advertising_campaign_submitted", title: "Advertisement submitted for review", message: `${name} was submitted successfully. The campaign must be reviewed and its final price approved before payment becomes available.`, metadata: { href: "/advertise" }, read: false, createdAt: now } },
      { upsert: true }
    );
  } catch {
    // Notification persistence must not undo a successfully submitted campaign.
  }

  return NextResponse.json({
    ok: true,
    id: result.insertedId.toString(),
    status: "pending_review",
    billingStatus: "not_configured",
    quotedPrice: quote ? quote.amount : null,
    message: quote ? `Campaign submitted for review. The listed price is GHS ${quote.amount.toFixed(2)}; payment opens once Kejetia Market approves the campaign.` : "Campaign submitted for review. Kejetia Market will confirm the price for this placement before payment becomes available."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view campaigns." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "Business Account advertising is available to Customer and eligible Vendor Accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const items = await db.collection("advertising_campaigns")
    .find({ advertiserUserId: user._id })
     .project({ name: 1, placement: 1, objective: 1, templateId: 1, creativeUrl: 1, creativeText: 1, textAnimation: 1, boostProductId: 1, destinationUrl: 1, ctaType: 1, ctaTarget: 1, startAt: 1, endAt: 1, budget: 1, currency: 1, pricingApprovedAt: 1, status: 1, billingStatus: 1, reviewNote: 1, createdAt: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 }).limit(50).toArray();
  const ids = items.map(item => item._id);
  const eventCounts = ids.length ? await db.collection("advertising_campaign_events").aggregate([
    { $match: { campaignId: { $in: ids } } },
    { $group: { _id: { campaignId: "$campaignId", eventType: "$eventType" }, count: { $sum: 1 } } }
  ]).toArray() : [];
  const metricsByCampaign = new Map<string, { impressions: number; clicks: number }>();
  for (const row of eventCounts) {
    const campaignId = row._id?.campaignId?.toString?.();
    if (!campaignId) continue;
    const metrics = metricsByCampaign.get(campaignId) || { impressions: 0, clicks: 0 };
    if (row._id.eventType === "impression") metrics.impressions = Number(row.count || 0);
    if (row._id.eventType === "click") metrics.clicks = Number(row.count || 0);
    metricsByCampaign.set(campaignId, metrics);
  }
  const reportedItems = items.map(item => {
    const metrics = metricsByCampaign.get(item._id.toString()) || { impressions: 0, clicks: 0 };
    return { ...item, performance: { ...metrics, ctr: metrics.impressions > 0 ? Math.round(metrics.clicks / metrics.impressions * 10000) / 100 : 0, metricBasis: "consented unique visitors per UTC day" } };
  });
  return NextResponse.json({ items: reportedItems }, { headers: { "Cache-Control": "no-store" } });
}
