import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify campaign payment." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account cannot verify advertiser campaign payments." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const campaignId = typeof body?.campaignId === "string" ? body.campaignId : "";
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  if (!ObjectId.isValid(campaignId) || !reference) return NextResponse.json({ error: "campaignId and payment reference are required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const campaigns = db.collection("advertising_campaigns");
  const campaign = await campaigns.findOne({ _id: new ObjectId(campaignId), advertiserUserId: user._id });
  if (!campaign || campaign.payment?.reference !== reference) return NextResponse.json({ error: "Payment reference does not match this campaign." }, { status: 409 });
  if (campaign.billingStatus === "paid") return NextResponse.json({ paid: true, status: campaign.status, message: "This campaign is already paid." });
  if (!["pending_review", "approved"].includes(campaign.status)) return NextResponse.json({ error: "This campaign is not eligible for payment verification." }, { status: 409 });
  const application = await db.collection("advertiser_applications").findOne({ _id: campaign.advertiserApplicationId, userId: user._id, status: { $in: ["pending", "approved"] } });
  if (!application) return NextResponse.json({ error: "A valid company application is required for campaign payment confirmation." }, { status: 409 });

  // Fast, deterministic eligibility checks before activating a paid campaign.
  // Payment can be collected while manual review is pending; failed checks must not auto-launch.
  const startAt = new Date(campaign.startAt);
  const endAt = new Date(campaign.endAt);
  const allowedPlacements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
  if (!allowedPlacements.includes(String(campaign.placement)) || Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt || endAt <= new Date()) {
    return NextResponse.json({ error: "Payment is recorded by the provider, but this campaign failed automated placement or date checks. It has not launched; contact advertising support with the payment reference." }, { status: 409 });
  }
  if (campaign.placement === "top_strip") {
    if (typeof campaign.creativeText !== "string" || !campaign.creativeText.trim() || campaign.creativeText.length > 180 || (typeof campaign.creativeUrl === "string" && campaign.creativeUrl)) {
      return NextResponse.json({ error: "This campaign failed the top-carousel creative checks. It has not launched; contact advertising support with the payment reference." }, { status: 409 });
    }
  } else if (typeof campaign.creativeUrl !== "string" || !/^data:image\\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(campaign.creativeUrl) || campaign.creativeUrl.length > 5_600_000) {
    return NextResponse.json({ error: "This campaign failed the image creative checks. It has not launched; contact advertising support with the payment reference." }, { status: 409 });
  }

  const provider = campaign.payment?.provider;
  let response: Response;
  let payload: { status?: boolean | string; data?: { status?: string; reference?: string; tx_ref?: string; amount?: number | string; currency?: string; id?: string | number } } | null;
  if (provider === "paystack") {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });
    response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store" });
    payload = await response.json().catch(() => null);
    const data = payload?.data;
    if (!response.ok || !payload?.status || data?.status !== "success") return NextResponse.json({ paid: false, status: data?.status || "unverified" }, { status: 409 });
    if (String(data.reference) !== reference || Number(data.amount) !== Math.round(Number(campaign.payment.amount) * 100) || String(data.currency).toUpperCase() !== "GHS") {
      return NextResponse.json({ error: "Payment amount, currency or reference does not match the approved campaign." }, { status: 409 });
    }
  } else if (provider === "flutterwave") {
    const secret = process.env.FLW_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY;
    if (!secret) return NextResponse.json({ error: "Flutterwave is not configured." }, { status: 503 });
    response = await fetch(`https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store" });
    payload = await response.json().catch(() => null);
    const data = payload?.data;
    if (!response.ok || payload?.status !== "success" || data?.status !== "successful") return NextResponse.json({ paid: false, status: data?.status || "unverified" }, { status: 409 });
    if (String(data.tx_ref) !== reference || String(data.currency).toUpperCase() !== "GHS" || Math.round(Number(data.amount) * 100) !== Math.round(Number(campaign.payment.amount) * 100)) {
      return NextResponse.json({ error: "Payment amount, currency or reference does not match the approved campaign." }, { status: 409 });
    }
  } else {
    return NextResponse.json({ error: "Unknown payment provider for this campaign." }, { status: 409 });
  }

  const now = new Date();
  const nextStatus = startAt.getTime() <= now.getTime() ? "active" : "scheduled";
  const update = await campaigns.updateOne(
    { _id: campaign._id, advertiserUserId: user._id, status: { $in: ["pending_review", "approved"] }, billingStatus: "payment_pending", "payment.reference": reference },
    { $set: { billingStatus: "paid", status: nextStatus, "payment.status": "paid", "payment.verifiedAt": now, "payment.transactionId": String(payload?.data?.id || ""), updatedAt: now } }
  );
  if (update.modifiedCount !== 1) {
    const current = await campaigns.findOne({ _id: campaign._id, advertiserUserId: user._id });
    if (current?.billingStatus !== "paid") return NextResponse.json({ error: "Payment was verified but the campaign status could not be updated. Contact support with your payment reference." }, { status: 409 });
  }
  return NextResponse.json({ paid: true, campaignId: campaign._id.toString(), status: nextStatus, message: nextStatus === "active" ? "Payment verified and automated eligibility checks passed. Your campaign is paid and active; no further manual activation wait is required." : "Payment verified and automated eligibility checks passed. Your campaign is paid and scheduled for its selected start time." });
}
