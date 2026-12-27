import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { isValidStoredCampaignCreative } from "@/lib/campaign-media";
import { isBoostCampaign } from "@/lib/kejetia-assist-rules.mjs";
import { recordBusinessEvent } from "@/lib/business-events";
import { recordAdvertisingPaymentLedger } from "@/lib/advertising-payment-ledger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify campaign payment." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account cannot verify advertiser campaign payments." }, { status: 403 });

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const campaignId = typeof body?.campaignId === "string" ? body.campaignId : "";
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  if (!ObjectId.isValid(campaignId) || !reference) return NextResponse.json({ error: "campaignId and payment reference are required." }, { status: 400 });

  const db = await getDatabase();
  const campaigns = db.collection("advertising_campaigns");
  const campaign = await campaigns.findOne({ _id: new ObjectId(campaignId), advertiserUserId: user._id });
  if (!campaign || campaign.payment?.reference !== reference) return NextResponse.json({ error: "Payment reference does not match this campaign." }, { status: 409 });
  if (campaign.billingStatus === "paid") return NextResponse.json({ paid: true, status: campaign.status, message: "This campaign is already paid." });
  // Verify the provider transaction even if campaign eligibility changed after checkout.
  // Captured funds must be recorded and sent to manual review, never left uncredited.
  const application = await db.collection("advertiser_applications").findOne({ _id: campaign.advertiserApplicationId, userId: user._id, status: "approved" });
  const validApplication = Boolean(application);

  // Evaluate eligibility now, but do not skip provider verification when
  // eligibility fails. A captured payment must still be recorded and reconciled.
  const startAt = new Date(campaign.startAt);
  const endAt = new Date(campaign.endAt);
  const allowedPlacements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
  const validDates = !Number.isNaN(startAt.getTime()) && !Number.isNaN(endAt.getTime()) && endAt > startAt && endAt > new Date();
  const validCreative = campaign.placement === "top_strip"
    ? typeof campaign.creativeText === "string" && Boolean(campaign.creativeText.trim()) && campaign.creativeText.length <= 180 && !(typeof campaign.creativeUrl === "string" && campaign.creativeUrl)
    : isBoostCampaign(campaign) || (typeof campaign.creativeUrl === "string" && isValidStoredCampaignCreative(campaign.creativeUrl, user._id.toString()));
  const eligible = campaign.status === "approved" && validApplication &&
    allowedPlacements.includes(String(campaign.placement)) && validDates && validCreative;

  if (campaign.payment?.provider !== "paystack") {
    return NextResponse.json({ error: "This campaign does not have a Paystack payment reference. Contact support before retrying payment." }, { status: 409 });
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });
  let response: Response;
  let payload: {
    status?: boolean;
    data?: {
      status?: string;
      reference?: string;
      amount?: number | string;
      currency?: string;
      id?: string | number;
    };
  } | null;
  try {
    response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    return NextResponse.json(
      { error: "Unable to verify campaign payment with Paystack right now. No campaign state was changed; please retry verification." },
      { status: 502 }
    );
  }
  const data = payload?.data;
  if (!response.ok || !payload?.status || data?.status !== "success") {
    return NextResponse.json({ paid: false, status: data?.status || "unverified" }, { status: 409 });
  }
  const expectedAmount = Math.round(Number(campaign.payment.amount) * 100);
  const verifiedAmount = Number(data.amount);
  if (String(data.reference) !== reference ||
      !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 ||
      !Number.isSafeInteger(verifiedAmount) || verifiedAmount <= 0 ||
      verifiedAmount !== expectedAmount ||
      String(data.currency).toUpperCase() !== "GHS") {
    const detectedAt = new Date();
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      {
        $set: {
          campaignId: campaign._id,
          reason: "verified_campaign_payment_amount_currency_or_reference_mismatch",
          status: "manual_review",
          detectedAt,
          expectedAmount: campaign.payment.amount,
          verifiedAmount: data.amount ?? null,
          verifiedCurrency: typeof data.currency === "string" ? data.currency : null,
          verifiedReference: typeof data.reference === "string" ? data.reference : null
        },
        $setOnInsert: { reference, provider: "paystack" }
      },
      { upsert: true }
    );
    return NextResponse.json({
      error: "Paystack reports a successful transaction, but its amount, currency or reference does not match the campaign. The transaction has been flagged for manual review; the campaign has not been activated."
    }, { status: 409 });
  }
  const transactionId = Number(data.id);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "verified_campaign_payment_missing_valid_transaction_id", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ error: "Payment was verified, but Paystack returned an invalid transaction ID. The payment needs manual review before campaign status can be updated." }, { status: 409 });
  }
  try {
    await recordAdvertisingPaymentLedger(db, {
      campaignId: campaign._id,
      advertiserUserId: user._id,
      provider: "paystack",
      reference,
      transactionId: String(transactionId),
      amountSubunit: verifiedAmount,
      currency: String(data.currency).toUpperCase(),
      verifiedAt: new Date()
    });
  } catch {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      {
        $set: {
          campaignId: campaign._id,
          reason: "advertising_billing_ledger_write_or_conflict",
          status: "manual_review",
          detectedAt: new Date(),
          expectedAmount: campaign.payment.amount,
          verifiedAmount,
          verifiedCurrency: String(data.currency).toUpperCase(),
          transactionId: String(transactionId)
        },
        $setOnInsert: { reference, provider: "paystack" }
      },
      { upsert: true }
    );
    return NextResponse.json(
      { error: "Paystack verified this payment, but its advertising ledger could not be reconciled safely. The campaign was not updated; contact support and do not pay again." },
      { status: 503 }
    );
  }

  const now = new Date();
  if (!eligible) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      {
        $set: {
          campaignId: campaign._id,
          reason: "paid_campaign_failed_automated_eligibility_checks",
          status: "manual_review",
          detectedAt: now
        },
        $setOnInsert: { reference, provider: "paystack" }
      },
      { upsert: true }
    );

    const update = await campaigns.updateOne(
      {
        _id: campaign._id,
        advertiserUserId: user._id,
        // Preserve the observed campaign status while recording captured funds.
        // A concurrent status change fails closed and is reconciled on retry.
        status: campaign.status,
        billingStatus: "payment_pending",
        "payment.provider": "paystack",
        "payment.reference": reference
      },
      {
        $set: {
          billingStatus: "paid",
          "payment.status": "paid",
          "payment.verifiedAt": now,
          "payment.transactionId": String(transactionId),
          updatedAt: now
        }
      }
    );

    let persisted = update.modifiedCount === 1
      ? await campaigns.findOne({ _id: campaign._id, advertiserUserId: user._id })
      : null;
    if (!persisted) {
      persisted = await campaigns.findOne({ _id: campaign._id, advertiserUserId: user._id });
    }

    const paymentRecorded =
      persisted?.billingStatus === "paid" &&
      persisted?.payment?.provider === "paystack" &&
      persisted?.payment?.reference === reference &&
      String(persisted?.payment?.transactionId || "") === String(transactionId);

    if (!paymentRecorded) {
      return NextResponse.json(
        { error: "Paystack verified the payment, but the campaign payment record could not be confirmed. The transaction has been flagged for manual review; contact support with your payment reference." },
        { status: 409 }
      );
    }

    if (!persisted || !["pending_review", "approved"].includes(String(persisted?.status))) {
      return NextResponse.json(
        { paid: true, manualReview: true, error: "Payment is recorded, but the campaign state changed during verification. It has been flagged for manual review; contact advertising support before taking further action." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { paid: true, launched: false, manualReview: true, error: "Payment was verified and recorded, but this campaign failed automated eligibility checks. It has not launched and has been flagged for manual review." },
      { status: 409 }
    );
  }

  const nextStatus = startAt.getTime() <= now.getTime() ? "active" : "scheduled";
  await campaigns.updateOne(
    { _id: campaign._id, advertiserUserId: user._id, status: "approved", billingStatus: "payment_pending", "payment.reference": reference },
    { $set: { billingStatus: "paid", status: nextStatus, "payment.status": "paid", "payment.verifiedAt": now, "payment.transactionId": String(transactionId), updatedAt: now } }
  );
  const persisted = await campaigns.findOne({ _id: campaign._id, advertiserUserId: user._id });
  const paymentMatches =
    persisted?.billingStatus === "paid" &&
    persisted?.payment?.provider === "paystack" &&
    persisted?.payment?.reference === reference &&
    String(persisted?.payment?.transactionId || "") === String(transactionId);
  if (paymentMatches) await recordBusinessEvent(db, "payment_confirmation", `payment_confirmation:${campaign._id.toString()}`, { method: "paystack", placement: String(campaign.placement || ""), amount: typeof campaign.budget === "number" ? campaign.budget : undefined, campaignId: campaign._id.toString() });
  const persistedCampaignStatus = String(persisted?.status || "");
  const campaignStatusConfirmed =
    paymentMatches &&
    ["active", "scheduled"].includes(persistedCampaignStatus);

  if (!campaignStatusConfirmed) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      {
        $set: {
          campaignId: campaign._id,
          reason: "verified_campaign_payment_state_mismatch_after_activation",
          status: "manual_review",
          detectedAt: new Date()
        },
        $setOnInsert: { reference, provider: "paystack" }
      },
      { upsert: true }
    );
    return NextResponse.json(
      {
        paid: paymentMatches,
        launched: false,
        manualReview: true,
        error: paymentMatches
          ? "Payment is recorded, but the campaign activation state could not be confirmed. It has been flagged for manual review."
          : "Paystack verified the payment, but the saved campaign payment reference, transaction ID, or paid status does not match. The transaction has been flagged for manual review."
      },
      { status: 409 }
    );
  }

  const actualStatus = persistedCampaignStatus as "active" | "scheduled";
  return NextResponse.json({
    paid: true,
    campaignId: campaign._id.toString(),
    status: actualStatus,
    message: actualStatus === "active"
      ? "Payment verified and the saved campaign status confirms it is paid and active."
      : "Payment verified and the saved campaign status confirms it is paid and scheduled for its selected start time."
  });
}
