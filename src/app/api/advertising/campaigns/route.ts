import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { ImageProcessingError, MAX_IMAGE_DATA_URL_CHARS, normalizeImageDataUrl } from "@/lib/image-processing";
import { readJsonBodyLimited } from "@/lib/request-body";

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
    return NextResponse.json({ error: "Only customer or seller accounts may manage advertiser campaigns. Staff and Super Admin accounts must use their assigned administrative tools." }, { status: 403, headers: { "Cache-Control": "no-store" } });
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
  const rawDestinationUrl = valueText(body.destinationUrl, 1000);
  let destinationUrl = "";
  if (rawDestinationUrl) {
    try {
      const parsedDestination = new URL(rawDestinationUrl);
      if (!["http:", "https:"].includes(parsedDestination.protocol) || !parsedDestination.hostname) throw new Error("invalid URL");
      destinationUrl = parsedDestination.toString();
    } catch {
      return NextResponse.json({ error: "Enter a valid destination link beginning with https:// or http://." }, { status: 400 });
    }
  }
  let storedCreativeUrl = "";
  if (placement === "top_strip") {
    if (!creativeText) return NextResponse.json({ error: "Enter the text to display in the homepage top carousel." }, { status: 400 });
    if (creativeUrl) return NextResponse.json({ error: "The homepage top carousel supports text only." }, { status: 400 });
  } else {
    if (!creativeUrl) return NextResponse.json({ error: "Upload a campaign image before submitting." }, { status: 400 });
    if (creativeUrl.length > MAX_IMAGE_DATA_URL_CHARS) return NextResponse.json({ error: "Campaign image source must be 15 MB or smaller." }, { status: 413 });
    try {
      const normalized = await normalizeImageDataUrl(creativeUrl, "campaign");
      storedCreativeUrl = `data:${normalized.contentType};base64,${normalized.buffer.toString("base64")}`;
    } catch (error) {
      const tooLarge = error instanceof ImageProcessingError && error.code === "too_large";
      return NextResponse.json({
        error: tooLarge
          ? "Campaign image source must be 15 MB or smaller."
          : "This campaign image could not be decoded. Choose a readable raster photo; supported formats are converted to WebP automatically."
      }, { status: tooLarge ? 413 : 415 });
    }
  }

  const startAt = validDate(body.startAt);
  const endAt = validDate(body.endAt);
  const budget = body.budget === null || body.budget === undefined || body.budget === "" ? null : Number(body.budget);

  const placements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
  if (!name || !placements.includes(placement) || !objective || !startAt || !endAt || endAt <= startAt) {
    return NextResponse.json({ error: "Provide a campaign name, valid placement, objective and valid start/end dates." }, { status: 400 });
  }
  if (startAt.getTime() < Date.now() - 60_000) return NextResponse.json({ error: "Campaign start time cannot be in the past." }, { status: 400 });
  if (budget !== null && (!Number.isFinite(budget) || budget < 0)) return NextResponse.json({ error: "Budget must be a valid non-negative amount." }, { status: 400 });

  const now = new Date();
  const result = await db.collection("advertising_campaigns").insertOne({
    advertiserApplicationId: application._id,
    advertiserUserId: user._id,
    businessName: application.businessName,
    name, placement, objective, creativeUrl: storedCreativeUrl, creativeText, destinationUrl,
    startAt, endAt,
    budget: budget === null ? null : Math.round(budget * 100) / 100,
    currency: "GHS",
    billingStatus: "not_configured",
    status: "pending_review",
    createdAt: now, updatedAt: now
  });

  return NextResponse.json({
    ok: true,
    id: result.insertedId.toString(),
    status: "pending_review",
    billingStatus: "not_configured",
    message: "Campaign submitted for review. Payment becomes available only after your company, campaign, and final price are approved."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view campaigns." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "Advertiser self-service is available to customer and eligible seller accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const items = await db.collection("advertising_campaigns")
    .find({ advertiserUserId: user._id })
    .project({ name: 1, placement: 1, objective: 1, creativeUrl: 1, creativeText: 1, destinationUrl: 1, startAt: 1, endAt: 1, budget: 1, currency: 1, status: 1, billingStatus: 1, reviewNote: 1, createdAt: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 }).limit(50).toArray();
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
