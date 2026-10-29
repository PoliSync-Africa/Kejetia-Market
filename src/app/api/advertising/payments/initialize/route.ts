import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to pay for a campaign." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account cannot pay for advertiser campaigns." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const campaignId = typeof body?.campaignId === "string" ? body.campaignId : "";
  const provider = body?.provider === "flutterwave" ? "flutterwave" : body?.provider === "paystack" ? "paystack" : "";
  if (!ObjectId.isValid(campaignId) || !provider) return NextResponse.json({ error: "Choose a valid campaign and payment provider." }, { status: 400 });

  const secret = provider === "paystack" ? process.env.PAYSTACK_SECRET_KEY : (process.env.FLW_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY);
  if (!secret) return NextResponse.json({ error: `${provider === "paystack" ? "Paystack" : "Flutterwave"} checkout is not configured.` }, { status: 503 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const campaigns = db.collection("advertising_campaigns");
  const campaign = await campaigns.findOne({ _id: new ObjectId(campaignId), advertiserUserId: user._id });
  if (!campaign) return NextResponse.json({ error: "Campaign not found for this business account." }, { status: 404 });
  if (!["pending_review", "approved"].includes(campaign.status)) return NextResponse.json({ error: "Only a campaign awaiting review or approved for launch can be paid." }, { status: 409 });
  const application = await db.collection("advertiser_applications").findOne({ _id: campaign.advertiserApplicationId, userId: user._id, status: { $in: ["pending", "approved"] } });
  if (!application) return NextResponse.json({ error: "A valid company application is required before campaign payment can be accepted." }, { status: 409 });
  if (campaign.billingStatus === "paid") return NextResponse.json({ error: "This campaign has already been paid." }, { status: 409 });
  const startAt = new Date(campaign.startAt);
  const endAt = new Date(campaign.endAt);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt || endAt <= new Date()) {
    return NextResponse.json({ error: "Campaign dates are invalid or have already ended. Update the campaign before paying." }, { status: 409 });
  }
  if (campaign.placement === "top_strip") {
    if (typeof campaign.creativeText !== "string" || !campaign.creativeText.trim() || campaign.creativeText.length > 180 || (typeof campaign.creativeUrl === "string" && campaign.creativeUrl)) {
      return NextResponse.json({ error: "The top-carousel text must be present and no longer than 180 characters before payment." }, { status: 409 });
    }
  } else if (typeof campaign.creativeUrl !== "string" || !/^data:image\\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(campaign.creativeUrl) || campaign.creativeUrl.length > 5_600_000) {
    return NextResponse.json({ error: "Upload a valid JPG, PNG, WebP, GIF or AVIF campaign image of 4 MB or less before payment." }, { status: 409 });
  }
  if (campaign.payment?.reference) {
    if (campaign.payment.provider === provider && typeof campaign.payment.checkoutUrl === "string" && campaign.payment.checkoutUrl) {
      return NextResponse.json({ provider, reference: campaign.payment.reference, checkoutUrl: campaign.payment.checkoutUrl });
    }
    return NextResponse.json({ error: "A payment session is already in progress. Resume the original provider checkout or contact support if the session expired." }, { status: 409 });
  }
  const amount = Number(campaign.budget);
  if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "The approved campaign price is not available yet. Contact advertising support for a quote." }, { status: 409 });
  const email = user.email || campaign.email;
  if (!email) return NextResponse.json({ error: "Add a valid account email before checkout." }, { status: 400 });

  const reference = `KMAD${provider === "paystack" ? "PS" : "FLW"}_${campaign._id.toString()}_${Date.now()}`;
  const claim = await campaigns.updateOne(
    { _id: campaign._id, advertiserUserId: user._id, status: { $in: ["pending_review", "approved"] }, billingStatus: { $ne: "paid" }, $or: [{ "payment.reference": { $exists: false } }, { "payment.reference": null }, { "payment.reference": "" }] },
    { $set: { "payment.provider": provider, "payment.reference": reference, "payment.amount": amount, "payment.currency": "GHS", "payment.initializedAt": new Date(), billingStatus: "payment_pending", updatedAt: new Date() } }
  );
  if (claim.modifiedCount !== 1) return NextResponse.json({ error: "Payment is already in progress or this campaign is no longer eligible for payment." }, { status: 409 });

  const callback = new URL("/checkout/callback", process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  callback.searchParams.set("campaignId", campaign._id.toString());
  let response: Response;
  let payload: { status?: boolean | string; data?: { authorization_url?: string; access_code?: string; link?: string } } | null;
  try {
    if (provider === "paystack") {
      response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: JSON.stringify({ email, amount: String(Math.round(amount * 100)), currency: "GHS", reference, callback_url: callback.toString(), metadata: { campaignId: campaign._id.toString(), type: "advertising_campaign" } }),
        cache: "no-store"
      });
      payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.status || !payload?.data?.authorization_url) throw new Error("Unable to initialize Paystack checkout.");
      await campaigns.updateOne({ _id: campaign._id, advertiserUserId: user._id, "payment.reference": reference }, { $set: { "payment.checkoutUrl": payload.data.authorization_url, updatedAt: new Date() } });
      return NextResponse.json({ provider, reference, checkoutUrl: payload.data.authorization_url });
    }
    response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ tx_ref: reference, amount, currency: "GHS", redirect_url: callback.toString(), customer: { email, name: [user.firstName, user.surname].filter(Boolean).join(" "), phonenumber: user.phone || undefined }, customizations: { title: "Kejetia Market Advertising" }, meta: { campaignId: campaign._id.toString(), type: "advertising_campaign" } }),
      cache: "no-store"
    });
    payload = await response.json().catch(() => null);
    if (!response.ok || payload?.status !== "success" || !payload?.data?.link) throw new Error("Unable to initialize Flutterwave checkout.");
    await campaigns.updateOne({ _id: campaign._id, advertiserUserId: user._id, "payment.reference": reference }, { $set: { "payment.checkoutUrl": payload.data.link, updatedAt: new Date() } });
    return NextResponse.json({ provider, reference, checkoutUrl: payload.data.link });
  } catch (error) {
    await campaigns.updateOne({ _id: campaign._id, advertiserUserId: user._id, "payment.reference": reference, billingStatus: "payment_pending" }, { $unset: { payment: "" }, $set: { billingStatus: "unpaid", updatedAt: new Date() } });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to initialize checkout." }, { status: 502 });
  }
}
