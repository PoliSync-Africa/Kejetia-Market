import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { isValidStoredCampaignCreative } from "@/lib/campaign-media";
import { isBoostCampaign } from "@/lib/kejetia-assist-rules.mjs";
import { ADS_FROZEN_MESSAGE, isAdvertisingFrozen } from "@/lib/advertising-account";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to pay for a campaign." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account cannot pay for advertiser campaigns." }, { status: 403 });

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const campaignId = typeof body?.campaignId === "string" ? body.campaignId : "";
  if (!ObjectId.isValid(campaignId)) return NextResponse.json({ error: "A valid campaignId is required." }, { status: 400 });
  if (body?.provider && body.provider !== "paystack") return NextResponse.json({ error: "Paystack is the only supported payment provider." }, { status: 400 });
  const provider = "paystack" as const;
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack checkout is not configured." }, { status: 503 });

  const db = await getDatabase();
  if (await isAdvertisingFrozen(db, user._id)) return NextResponse.json({ error: ADS_FROZEN_MESSAGE }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const campaigns = db.collection("advertising_campaigns");
  const campaign = await campaigns.findOne({ _id: new ObjectId(campaignId), advertiserUserId: user._id });
  if (!campaign) return NextResponse.json({ error: "Campaign not found for this business account." }, { status: 404 });
  // Never collect advertising money until both the company and campaign have
  // completed human approval. Pending review is not payment eligibility.
  if (campaign.status !== "approved") return NextResponse.json({ error: "This campaign must be approved by Kejetia Market before payment can be accepted." }, { status: 409 });
  if (!(campaign.pricingApprovedAt instanceof Date || (typeof campaign.pricingApprovedAt === "string" && !Number.isNaN(new Date(campaign.pricingApprovedAt).getTime()))) || !campaign.pricingApprovedBy) return NextResponse.json({ error: "Kejetia Market must approve the final campaign price before payment can be accepted." }, { status: 409 });
  const application = await db.collection("advertiser_applications").findOne({ _id: campaign.advertiserApplicationId, userId: user._id, status: "approved" });
  if (!application) return NextResponse.json({ error: "Your company application must be approved before campaign payment can be accepted." }, { status: 409 });
  if (campaign.billingStatus === "paid") return NextResponse.json({ error: "This campaign has already been paid." }, { status: 409 });
  if (campaign.billingStatus === "admin_comped") return NextResponse.json({ error: "This campaign has an audited Super Admin fee waiver; no payment is due." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  const startAt = new Date(campaign.startAt);
  const endAt = new Date(campaign.endAt);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt || endAt <= new Date()) {
    return NextResponse.json({ error: "Campaign dates are invalid or have already ended. Update the campaign before paying." }, { status: 409 });
  }
  if (campaign.placement === "top_strip") {
    if (typeof campaign.creativeText !== "string" || !campaign.creativeText.trim() || campaign.creativeText.length > 180 || (typeof campaign.creativeUrl === "string" && campaign.creativeUrl)) {
      return NextResponse.json({ error: "The top-carousel text must be present and no longer than 180 characters before payment." }, { status: 409 });
    }
  } else if (isBoostCampaign(campaign)) {
    // A boost shows the vendor's own live listing, so it carries no uploaded image.
  } else if (typeof campaign.creativeUrl !== "string" || !isValidStoredCampaignCreative(campaign.creativeUrl, user._id.toString())) {
    return NextResponse.json({ error: "Upload a valid campaign image through Kejetia Market before payment. The image must be stored in your account's approved R2 campaign folder." }, { status: 409 });
  }
  if (campaign.payment?.reference) {
    const existingReference = campaign.payment.reference;
    const initializedAt = campaign.payment.initializedAt;

    if (campaign.payment.provider !== provider) {
      return NextResponse.json({ error: "A payment session already exists with a different provider. Its reference has been preserved; contact support before retrying." }, { status: 409 });
    }

    let verifyResponse: Response;
    let verifyPayload: {
      status?: boolean;
      message?: string;
      data?: { status?: string; reference?: string };
    } | null;
    try {
      verifyResponse = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(existingReference)}`,
        {
          headers: { Authorization: `Bearer ${secret}` },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000)
        }
      );
      verifyPayload = await verifyResponse.json().catch(() => null);
    } catch {
      return NextResponse.json(
        { error: "Paystack could not verify the existing campaign payment. Its reference has been preserved; please try again later." },
        { status: 502 }
      );
    }

    const transactionStatus = String(verifyPayload?.data?.status || "").toLowerCase();
    const verifiedTransactionExists = verifyResponse.ok && verifyPayload?.status === true;
    const referenceMatches = String(verifyPayload?.data?.reference || "") === existingReference;

    if (verifiedTransactionExists && referenceMatches && transactionStatus === "success") {
      return NextResponse.json(
        { error: "Paystack confirms this campaign transaction succeeded. Verify or reconcile that payment instead of starting another." },
        { status: 409 }
      );
    }

    if (verifiedTransactionExists && referenceMatches &&
        (transactionStatus === "ongoing" || transactionStatus === "pending")) {
      if (typeof campaign.payment.checkoutUrl === "string" &&
          campaign.payment.checkoutUrl.startsWith("https://")) {
        return NextResponse.json({
          provider,
          reference: existingReference,
          checkoutUrl: campaign.payment.checkoutUrl
        });
      }
      return NextResponse.json(
        { error: "The existing Paystack transaction is still pending, but its checkout link is unavailable. Its reference has been preserved; contact support before starting another payment." },
        { status: 409 }
      );
    }

    const terminalFailureConfirmed =
      verifiedTransactionExists &&
      referenceMatches &&
      (transactionStatus === "failed" || transactionStatus === "abandoned");
    const notFoundConfirmed =
      verifyResponse.status === 404 &&
      verifyPayload?.status === false &&
      typeof verifyPayload?.message === "string" &&
      /transaction reference not found/i.test(verifyPayload.message);

    if (!terminalFailureConfirmed && !notFoundConfirmed) {
      return NextResponse.json(
        { error: "The existing campaign payment could not be safely verified. Its reference has been preserved; please try again later." },
        { status: 409 }
      );
    }

    const release = await campaigns.updateOne(
      {
        _id: campaign._id,
        advertiserUserId: user._id,
        billingStatus: "payment_pending",
        "payment.provider": provider,
        "payment.reference": existingReference,
        "payment.initializedAt": initializedAt
      },
      { $unset: { payment: "" }, $set: { billingStatus: "unpaid", updatedAt: new Date() } }
    );
    if (release.modifiedCount !== 1) {
      return NextResponse.json({ error: "Campaign payment state changed during recovery. Refresh and try again." }, { status: 409 });
    }
  }
  const amount = Number(campaign.budget);
  const amountInSubunit = Math.round(amount * 100);
  if (campaign.budget === null || campaign.budget === undefined || !Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(amountInSubunit) || amountInSubunit <= 0) {
    return NextResponse.json({ error: "Kejetia Market must confirm the campaign price after approval before payment can begin." }, { status: 409 });
  }
  const email = user.email || campaign.email;
  if (!email) return NextResponse.json({ error: "Add a valid account email before checkout." }, { status: 400 });

  const reference = `KMADPS_${campaign._id.toString()}_${Date.now()}`;
  const claim = await campaigns.updateOne(
    { _id: campaign._id, advertiserUserId: user._id, status: "approved", billingStatus: { $nin: ["paid", "admin_comped", "payment_pending"] }, $or: [{ "payment.reference": { $exists: false } }, { "payment.reference": null }, { "payment.reference": "" }] },
    { $set: { "payment.provider": provider, "payment.reference": reference, "payment.amount": amount, "payment.currency": "GHS", "payment.initializedAt": new Date(), billingStatus: "payment_pending", updatedAt: new Date() } }
  );
  if (claim.modifiedCount !== 1) return NextResponse.json({ error: "Payment is already in progress or this campaign is no longer eligible for payment." }, { status: 409 });

  const callback = new URL("/advertise/payment/callback", process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  callback.searchParams.set("campaignId", campaign._id.toString());
  let response: Response;
  let payload: { status?: boolean | string; data?: { authorization_url?: string; access_code?: string; link?: string } } | null;
  try {
    response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email, amount: String(amountInSubunit), currency: "GHS", reference, callback_url: callback.toString(), metadata: { campaignId: campaign._id.toString(), type: "advertising_campaign" } }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.status || !payload?.data?.authorization_url) throw new Error("Unable to initialize Paystack checkout.");
    await campaigns.updateOne({ _id: campaign._id, advertiserUserId: user._id, "payment.reference": reference }, { $set: { "payment.checkoutUrl": payload.data.authorization_url, updatedAt: new Date() } });
    return NextResponse.json({ provider, reference, checkoutUrl: payload.data.authorization_url });
  } catch {
    // Paystack may have accepted the request before a timeout or malformed response.
    // Preserve the reference so recovery verifies it before any new initialization.
    return NextResponse.json(
      { error: "Paystack checkout could not be confirmed. The campaign payment reference has been preserved to prevent duplicate charges; retry later or contact support." },
      { status: 502 }
    );
  }
}
