import { NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { validateCampaignCreativeUrl } from "@/lib/campaign-media";
import { isBoostCampaign, normalizeTextAnimation } from "@/lib/kejetia-assist-rules.mjs";
import { readJsonBodyLimited } from "@/lib/request-body";
import { resolveCampaignCta } from "@/lib/advertising-cta";
import { quoteAdCampaign } from "@/lib/advertising-rules.mjs";
import { ADS_FROZEN_MESSAGE, isAdvertisingFrozen } from "@/lib/advertising-account";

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

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to edit a campaign." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Only eligible customer or seller accounts may edit campaigns." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && contentLength > MAX_CAMPAIGN_REQUEST_BYTES) {
    return NextResponse.json({ error: "Campaign request must be 22 MB or smaller." }, { status: 413 });
  }

  const id = new URL(request.url).pathname.split("/").filter(Boolean).pop() || "";
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid campaign ID." }, { status: 400 });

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

  const name = valueText(body.name, 120);
  const placement = valueText(body.placement, 50);
  const objective = valueText(body.objective, 80);
  const creativeUrl = typeof body.creativeUrl === "string" ? body.creativeUrl.trim() : "";
  const creativeText = valueText(body.creativeText, 180);
  const templateId = valueText(body.templateId, 40);
  const startAt = validDate(body.startAt);
  const endAt = validDate(body.endAt);
  const placements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];

  if (!name || !placements.includes(placement) || !objective || !startAt || !endAt || endAt <= startAt) {
    return NextResponse.json({ error: "Provide a campaign name, valid placement, objective and valid start/end dates." }, { status: 400 });
  }
  if (startAt.getTime() < Date.now() - 60_000) return NextResponse.json({ error: "Campaign start time cannot be in the past." }, { status: 400 });

  const db = await getDatabase();
  if (await isAdvertisingFrozen(db, user._id)) return NextResponse.json({ error: ADS_FROZEN_MESSAGE }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const cta = await resolveCampaignCta(db, body, user._id.toString());
  if (!cta.ok) return NextResponse.json({ error: cta.error }, { status: 400 });
  const destinationUrl = cta.destinationUrl;
  // The price comes from the approved rate card, never from the advertiser.
  const quote = quoteAdCampaign(placement, startAt, endAt);
  if (placement !== "top_strip") {
    const settings = await db.collection("platform_settings").findOne(({ _id: "advertising_template_settings" } as unknown as Filter<Document>));
    const availableTemplates = Array.isArray(settings?.templates) ? settings.templates : [
      { id: "hero-sale", enabled: true }, { id: "brand-spotlight", enabled: true }, { id: "seasonal-event", enabled: true }
    ];
    if (!templateId || !availableTemplates.some((item: { id?: string; enabled?: boolean }) => item.id === templateId && item.enabled !== false)) {
      return NextResponse.json({ error: "Choose a currently enabled promotional template and accept its final preview before saving." }, { status: 400 });
    }
  }
  const campaigns = db.collection("advertising_campaigns");
  const campaign = await campaigns.findOne({ _id: new ObjectId(id), advertiserUserId: user._id });
  if (!campaign) return NextResponse.json({ error: "Campaign not found for this account." }, { status: 404 });
  if (isBoostCampaign(campaign)) return NextResponse.json({ error: "A boost follows its listing and cannot be edited here. Change the listing in your Vendor Centre instead." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (!["pending_review", "rejected"].includes(campaign.status)) {
    return NextResponse.json({ error: "Only campaigns awaiting review or rejected campaigns can be edited. Active or approved campaigns require support." }, { status: 409 });
  }
  if (campaign.billingStatus === "payment_pending" || campaign.billingStatus === "paid") {
    return NextResponse.json({ error: "This campaign cannot be edited while payment is in progress or after payment has been recorded. Contact advertising support if a correction is needed." }, { status: 409 });
  }

  let storedCreativeUrl = "";
  if (placement === "top_strip") {
    if (!creativeText) return NextResponse.json({ error: "Enter the text to display in the homepage top carousel." }, { status: 400 });
    if (creativeUrl) return NextResponse.json({ error: "The homepage top carousel supports text only." }, { status: 400 });
  } else {
    if (!creativeUrl) return NextResponse.json({ error: "Upload a campaign image before submitting." }, { status: 400 });
    if (creativeUrl.startsWith("data:")) {
      // Preserve legacy base64 creatives only when the existing value is unchanged.
      // Any replacement must use the secure R2 uploader to avoid further DB bloat.
      if (campaign.creativeUrl !== creativeUrl) {
        return NextResponse.json({ error: "Upload a replacement campaign image with the secure image uploader." }, { status: 415, headers: { "Cache-Control": "no-store" } });
      }
      storedCreativeUrl = campaign.creativeUrl;
    } else {
      const validatedUrl = validateCampaignCreativeUrl(creativeUrl, user._id.toString());
      if (!validatedUrl) {
        return NextResponse.json({ error: "Upload a campaign image with the secure image uploader before saving." }, { status: 415, headers: { "Cache-Control": "no-store" } });
      }
      storedCreativeUrl = validatedUrl;
    }
  }

  // Ensure the version always advances, even when two writes happen in the same millisecond.
  const previousUpdatedAt = campaign.updatedAt instanceof Date ? campaign.updatedAt.getTime() : 0;
  const now = new Date(Math.max(Date.now(), previousUpdatedAt + 1));
  const updateResult = await campaigns.updateOne(
    {
      _id: campaign._id,
      advertiserUserId: user._id,
      status: { $in: ["pending_review", "rejected"] },
      billingStatus: { $nin: ["payment_pending", "paid"] },
      // Compare the version read above so two overlapping edits cannot overwrite each other.
      updatedAt: campaign.updatedAt ?? null
    },
    {
      $set: {
        name, placement, objective, templateId: placement === "top_strip" ? null : templateId, creativeUrl: storedCreativeUrl, creativeText, destinationUrl, textAnimation: placement === "top_strip" ? normalizeTextAnimation(body.textAnimation) : "none", ctaType: cta.ctaType, ctaTarget: cta.ctaTarget, startAt, endAt,
        budget: quote ? quote.amount : null,
        status: "pending_review",
        updatedAt: now
      },
      $unset: { reviewNote: "" }
    }
  );

  // The campaign may have changed after the initial read. Only report success
  // when this conditional update actually matched the still-editable record.
  if (updateResult.matchedCount !== 1) {
    return NextResponse.json({
      error: "This campaign changed while you were editing it. Refresh the page and try again."
    }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({
    ok: true,
    status: "pending_review",
    message: "Campaign changes saved and returned for review."
  }, { headers: { "Cache-Control": "no-store" } });
}
