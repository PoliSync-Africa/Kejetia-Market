import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";

export const dynamic = "force-dynamic";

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

  const id = new URL(request.url).pathname.split("/").filter(Boolean).pop() || "";
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid campaign ID." }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Provide valid campaign details." }, { status: 400 });

  const name = valueText(body.name, 120);
  const placement = valueText(body.placement, 50);
  const objective = valueText(body.objective, 80);
  const creativeUrl = valueText(body.creativeUrl, 5_600_000);
  const creativeText = valueText(body.creativeText, 180);
  const destinationUrl = "";
  const startAt = validDate(body.startAt);
  const endAt = validDate(body.endAt);
  const budget = body.budget === null || body.budget === undefined || body.budget === "" ? null : Number(body.budget);
  const placements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];

  if (!name || !placements.includes(placement) || !objective || !startAt || !endAt || endAt <= startAt) {
    return NextResponse.json({ error: "Provide a campaign name, valid placement, objective and valid start/end dates." }, { status: 400 });
  }
  if (startAt.getTime() < Date.now() - 60_000) return NextResponse.json({ error: "Campaign start time cannot be in the past." }, { status: 400 });
  if (placement === "top_strip") {
    if (!creativeText) return NextResponse.json({ error: "Enter the text to display in the homepage top carousel." }, { status: 400 });
    if (creativeUrl) return NextResponse.json({ error: "The homepage top carousel supports text only." }, { status: 400 });
  } else {
    if (!/^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(creativeUrl)) return NextResponse.json({ error: "Upload an image in JPG, PNG, WebP, GIF or AVIF format. External media URLs are not accepted." }, { status: 400 });
    if (creativeUrl.length > 5_600_000) return NextResponse.json({ error: "Campaign image must be 4 MB or smaller." }, { status: 413 });
  }
  if (budget !== null && (!Number.isFinite(budget) || budget < 0)) return NextResponse.json({ error: "Budget must be a valid non-negative amount." }, { status: 400 });

  const db = await getDatabase();
  const campaigns = db.collection("advertising_campaigns");
  const campaign = await campaigns.findOne({ _id: new ObjectId(id), advertiserUserId: user._id });
  if (!campaign) return NextResponse.json({ error: "Campaign not found for this account." }, { status: 404 });
  if (!["pending_review", "rejected"].includes(campaign.status)) {
    return NextResponse.json({ error: "Only campaigns awaiting review or rejected campaigns can be edited. Active or approved campaigns require support." }, { status: 409 });
  }
  if (campaign.billingStatus === "payment_pending" || campaign.billingStatus === "paid") {
    return NextResponse.json({ error: "This campaign cannot be edited while payment is in progress or after payment has been recorded. Contact advertising support if a correction is needed." }, { status: 409 });
  }

  const now = new Date();
  await campaigns.updateOne(
    { _id: campaign._id, advertiserUserId: user._id, status: { $in: ["pending_review", "rejected"] } },
    {
      $set: {
        name, placement, objective, creativeUrl, creativeText, destinationUrl, startAt, endAt,
        budget: budget === null ? null : Math.round(budget * 100) / 100,
        status: "pending_review",
        updatedAt: now
      },
      $unset: { reviewNote: "" }
    }
  );

  return NextResponse.json({
    ok: true,
    status: "pending_review",
    message: "Campaign changes saved and returned for review."
  }, { headers: { "Cache-Control": "no-store" } });
}
