import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid, verifyPaystackSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifyPaystackSignature(rawBody, request.headers.get("x-paystack-signature"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let payload: { event?: string; data?: { reference?: string; id?: number } };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  }
  const reference = payload.data?.reference;
  if (payload.event !== "charge.success" || !reference) return NextResponse.json({ ok: true });

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return new NextResponse("Payment service not configured", { status: 503 });
  let verifyResponse: Response;
  let verifyPayload: { status?: boolean; message?: string; data?: {
    status?: string;
    reference?: string;
    amount?: number | string;
    currency?: string;
    id?: number | string;
  } } | null;
  try {
    verifyResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    verifyPayload = await verifyResponse.json().catch(() => null);
  } catch {
    // A temporary network error must invite Paystack to retry the webhook.
    // Never acknowledge a payment event before its transaction is verified.
    return new NextResponse("Payment verification temporarily unavailable", { status: 503 });
  }
  const data = verifyPayload?.data;
  // An unsuccessful API response or missing verification payload is not proof
  // that the charge failed. Keep the webhook retryable so transient Paystack
  // issues do not silently discard a charge.success event.
  if (!verifyResponse.ok || verifyPayload?.status !== true || !data) {
    return new NextResponse("Payment verification response was incomplete; retry webhook", { status: 503 });
  }

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const verifiedStatus = String(data.status || "").toLowerCase();
  if (verifiedStatus !== "success") {
    // A confirmed terminal non-success status conflicts with charge.success.
    // Record it for investigation and acknowledge to avoid futile retries.
    if (["failed", "abandoned", "cancelled", "expired"].includes(verifiedStatus)) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        {
          $setOnInsert: {
            reference,
            provider: "paystack",
            reason: "charge_success_webhook_but_provider_status_terminal_failure",
            providerStatus: verifiedStatus,
            status: "manual_review",
            detectedAt: new Date()
          }
        },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }

    // Pending/ongoing/unknown statuses may settle shortly; ask Paystack to retry.
    return new NextResponse("Payment is not yet confirmed successful; retry webhook", { status: 503 });
  }

  const verifiedAmountAtWebhook = Number(data.amount);
  const validVerifiedAmount = Number.isSafeInteger(verifiedAmountAtWebhook) && verifiedAmountAtWebhook > 0;
  const validVerifiedCurrency = String(data.currency || "").toUpperCase() === "GHS";
  if (String(data.reference) !== reference || !validVerifiedAmount || !validVerifiedCurrency) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      {
        $setOnInsert: {
          reference,
          provider: "paystack",
          reason: "verified_webhook_payment_reference_amount_or_currency_mismatch",
          status: "manual_review",
          detectedAt: new Date()
        }
      },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }
  const order = await db.collection("orders").findOne({ "payment.reference": reference, "payment.provider": "paystack" });
  if (order) {
    if (!["pending_payment", "paid"].includes(String(order.status))) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "late_payment_after_order_cancellation", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const items = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
    let expectedTotal: number;
    try { expectedTotal = calculateOrderPayableTotal(order as unknown as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number }); } catch { return NextResponse.json({ ok: true }); }
    const expectedFee = calculateOrderPlatformFee(items);
    const expectedAmount = amountToSubunit(expectedTotal);
    const verifiedAmount = Number(data.amount);
    if (Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
        Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
        !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 ||
        !Number.isSafeInteger(verifiedAmount) || verifiedAmount <= 0 ||
        verifiedAmount !== expectedAmount ||
        String(data.currency).toUpperCase() !== String(order.currency).toUpperCase()) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "verified_payment_order_totals_mismatch", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const transactionId = Number(data.id);
    if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "verified_payment_missing_valid_transaction_id", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    try {
      await markOrderPaid(db, order._id, "paystack", reference, String(transactionId), Number(order.total), String(order.currency));
    } catch (error) {
      const code = error instanceof Error ? error.message : "PAYMENT_STATE_UNCONFIRMED";
      if (!["ORDER_NOT_PAYABLE", "PAYMENT_PROVIDER_NOT_ALLOWED", "PAYMENT_REFERENCE_MISMATCH", "PAYMENT_MISMATCH"].includes(code)) {
        throw error;
      }
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        {
          $setOnInsert: {
            reference,
            provider: "paystack",
            orderId: order._id,
            reason: "verified_payment_could_not_be_applied_to_order",
            status: "manual_review",
            detectedAt: new Date()
          }
        },
        { upsert: true }
      );
      // The verified payment is now safely flagged for manual review. A retry
      // cannot resolve this order-state conflict, so acknowledge the webhook.
      return NextResponse.json({ ok: true });
    }
  } else {
    const campaigns = db.collection("advertising_campaigns");
    const campaign = await campaigns.findOne({ "payment.reference": reference, "payment.provider": "paystack" });
    if (!campaign) return NextResponse.json({ ok: true });
    const expectedAmount = amountToSubunit(Number(campaign.payment?.amount));
    const verifiedAmount = Number(data.amount);
    if (!Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 ||
        !Number.isSafeInteger(verifiedAmount) || verifiedAmount <= 0 ||
        verifiedAmount !== expectedAmount ||
        String(campaign.payment?.currency || "GHS").toUpperCase() !== String(data.currency).toUpperCase()) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "verified_campaign_payment_amount_mismatch", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }

    const campaignTransactionId = Number(data.id);
    if (!Number.isSafeInteger(campaignTransactionId) || campaignTransactionId <= 0) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "verified_campaign_payment_missing_valid_transaction_id", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }

    // Webhook completion must apply the same automated launch checks as the
    // browser verification path, so a successful payment works even if the
    // advertiser closes the checkout tab before returning to the site.
    const startAt = new Date(campaign.startAt);
    const endAt = new Date(campaign.endAt);
    const allowedPlacements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
    const validDates = !Number.isNaN(startAt.getTime()) && !Number.isNaN(endAt.getTime()) && endAt > startAt && endAt > new Date();
    const validCreative = campaign.placement === "top_strip"
      ? typeof campaign.creativeText === "string" && Boolean(campaign.creativeText.trim()) && campaign.creativeText.length <= 180 && !(typeof campaign.creativeUrl === "string" && campaign.creativeUrl)
      : typeof campaign.creativeUrl === "string" && /^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(campaign.creativeUrl) && campaign.creativeUrl.length <= 5_600_000;
    const eligible = ["pending_review", "approved"].includes(String(campaign.status)) && allowedPlacements.includes(String(campaign.placement)) && validDates && validCreative;
    const now = new Date();
    const nextStatus = startAt.getTime() <= now.getTime() ? "active" : "scheduled";
    const set: Record<string, unknown> = {
      billingStatus: "paid",
      "payment.status": "paid",
      "payment.transactionId": String(campaignTransactionId),
      "payment.verifiedAt": now,
      updatedAt: now
    };
    if (eligible) {
      set.status = nextStatus;
    } else {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "paid_campaign_failed_automated_eligibility_checks", status: "manual_review", detectedAt: now } },
        { upsert: true }
      );
    }
    await campaigns.updateOne(
      { _id: campaign._id, "payment.reference": reference, "payment.provider": "paystack", billingStatus: { $ne: "paid" } },
      { $set: set }
    );
  }

  // Idempotent order and campaign updates are authoritative; event logging is best-effort.
  try {
    await db.collection("payment_events").updateOne(
      { key: `paystack:${reference}:${payload.event}` },
      { $setOnInsert: { key: `paystack:${reference}:${payload.event}`, provider: "paystack", reference, receivedAt: new Date() } },
      { upsert: true }
    );
  } catch {
    // Do not reverse or suppress a verified payment because event logging failed.
  }
  return NextResponse.json({ ok: true });
}
