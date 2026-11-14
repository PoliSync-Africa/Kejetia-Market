import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";
import { holdSellerPayoutsForManualReview } from "@/lib/seller-payout-accounting";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid, verifyPaystackSignature } from "@/lib/payments";
import type { Db, Document } from "mongodb";

type PaystackRefundWebhookStatus = "pending" | "processing" | "needs_attention" | "failed" | "processed";

const REFUND_EVENT_STATUS: Record<string, PaystackRefundWebhookStatus> = {
  "refund.pending": "pending",
  "refund.processing": "processing",
  "refund.needs-attention": "needs_attention",
  "refund.failed": "failed",
  "refund.processed": "processed"
};

const REFUND_STATUS_RANK: Record<string, number> = {
  requested: 0,
  pending_confirmation: 0,
  pending: 1,
  processing: 2,
  needs_attention: 2,
  failed: 3,
  processed: 4
};

async function handleRefundWebhook(
  eventName: string,
  data: { transaction_reference?: string; refund_reference?: string | null; amount?: number | string; currency?: string },
  db: Db
) {
  const nextStatus = REFUND_EVENT_STATUS[eventName];
  if (!nextStatus) return NextResponse.json({ ok: true });

  const transactionReference = typeof data.transaction_reference === "string" ? data.transaction_reference.trim() : "";
  const amountSubunit = Number(data.amount);
  const currency = String(data.currency || "").toUpperCase();
  if (!transactionReference || !Number.isSafeInteger(amountSubunit) || amountSubunit <= 0 || currency !== "GHS") {
    return new NextResponse("Invalid refund notification", { status: 400 });
  }

  const refunds = db.collection("payment_refunds");
  let refund = null;
  if (typeof data.refund_reference === "string" && data.refund_reference.trim()) {
    refund = await refunds.findOne({
      provider: "paystack",
      $or: [
        { reference: data.refund_reference.trim() },
        { providerRefundId: data.refund_reference.trim() }
      ]
    });
  }
  if (!refund) {
    const matches = await refunds.find({
      provider: "paystack",
      transactionReference,
      amountSubunit,
      currency
    }).limit(2).toArray();
    if (matches.length === 1) refund = matches[0];
    else if (matches.length > 1) {
      await db.collection("payment_events").updateOne(
        { key: `paystack:refund-ambiguous:${transactionReference}:${amountSubunit}:${eventName}` },
        { $setOnInsert: { key: `paystack:refund-ambiguous:${transactionReference}:${amountSubunit}:${eventName}`, provider: "paystack", transactionReference, amountSubunit, currency, event: eventName, manualReview: true, receivedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true, manualReview: true });
    }
  }

  if (!refund) {
    await db.collection("payment_events").updateOne(
      { key: `paystack:refund-unmatched:${transactionReference}:${amountSubunit}:${eventName}` },
      { $setOnInsert: { key: `paystack:refund-unmatched:${transactionReference}:${amountSubunit}:${eventName}`, provider: "paystack", transactionReference, amountSubunit, currency, event: eventName, manualReview: true, receivedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, manualReview: true });
  }

  const currentStatus = String(refund.status || "requested");
  const status = (REFUND_STATUS_RANK[currentStatus] ?? 0) > REFUND_STATUS_RANK[nextStatus] ? currentStatus : nextStatus;
  const now = new Date();
  await refunds.updateOne(
    { _id: refund._id, status: currentStatus },
    { $set: { status, providerRefundId: typeof data.refund_reference === "string" ? data.refund_reference : refund.providerRefundId ?? null, lastWebhookEvent: eventName, providerUpdatedAt: now, updatedAt: now } }
  );
  const persistedRefund = await refunds.findOne({ _id: refund._id });
  const effectiveStatus = String(persistedRefund?.status || status);
  const processed = effectiveStatus === "processed";
  const payoutStatus = processed ? "cancelled" : "held_pending_manual_review";
  const orderSet: Record<string, unknown> = {
    "financial.refundStatus": effectiveStatus,
    "financial.refundReference": refund.reference,
    "financial.sellerPayoutStatus": payoutStatus,
    "financial.payoutHoldReason": processed ? "order_refunded_to_buyer" : "dispute_refund_pending_provider",
    updatedAt: now
  };
  const orderUpdate: { $set: Record<string, unknown>; $unset?: Record<string, ""> } = { $set: orderSet };
  if (processed) {
    orderSet.status = "refunded";
    orderUpdate.$unset = { "financial.sellerPayoutEligibleAt": "" };
  }
  await db.collection("orders").updateOne(
    { _id: refund.orderId, "payment.reference": transactionReference },
    orderUpdate
  );

  await db.collection("order_disputes").updateOne(
    { _id: refund.disputeId },
    { $set: { refundStatus: effectiveStatus, refundReference: refund.reference, refundUpdatedAt: now, updatedAt: now } }
  );

  await db.collection("financial_ledger").updateOne(
    { orderId: refund.orderId, type: "sale" },
    { $set: { refundStatus: effectiveStatus, refundReference: refund.reference, sellerPayoutStatus: payoutStatus, payoutHoldReason: processed ? "order_refunded_to_buyer" : "dispute_refund_pending_provider", updatedAt: now } }
  );

  const reversibleStatuses = ["held", "held_pending_delivery_confirmation", "held_pending_manual_review", "eligible", "eligible_pending_settlement", "processing"];
  await db.collection("seller_payouts").updateMany(
    { orderId: refund.orderId, status: { $in: reversibleStatuses } },
    {
      $set: { status: payoutStatus, blockedReason: processed ? "order_refunded_to_buyer" : "dispute_refund_pending_provider", updatedAt: now },
      $unset: { payoutEligibleAt: "" }
    }
  );

  if (processed) {
    const order = await db.collection("orders").findOne({ _id: refund.orderId }, { projection: { "financial.itemAllocations": 1, "financial.allocations.items": 1 } });
    const allocationFilters = [{ "allocation.payoutStatus": { $in: reversibleStatuses } }];
    if (Array.isArray(order?.financial?.itemAllocations) && order.financial.itemAllocations.length) {
      await db.collection("orders").updateOne(
        { _id: refund.orderId },
        { $set: {
          "financial.itemAllocations.$[allocation].payoutStatus": "cancelled",
          "financial.itemAllocations.$[allocation].payoutHoldReason": "order_refunded_to_buyer"
        }, $unset: { "financial.itemAllocations.$[allocation].payoutEligibleAt": "" } },
        { arrayFilters: allocationFilters }
      );
    }
    if (Array.isArray(order?.financial?.allocations?.items) && order.financial.allocations.items.length) {
      await db.collection("orders").updateOne(
        { _id: refund.orderId },
        { $set: {
          "financial.allocations.items.$[allocation].payoutStatus": "cancelled",
          "financial.allocations.items.$[allocation].payoutHoldReason": "order_refunded_to_buyer"
        }, $unset: { "financial.allocations.items.$[allocation].payoutEligibleAt": "" } },
        { arrayFilters: allocationFilters }
      );
    }
  }

  await db.collection("admin_audit_log").updateOne(
    { action: "provider_refund_status_updated", targetType: "order_dispute", targetId: refund.disputeId, refundReference: refund.reference, providerStatus: effectiveStatus },
    { $setOnInsert: { action: "provider_refund_status_updated", actorType: "system", targetType: "order_dispute", targetId: refund.disputeId, orderId: refund.orderId, refundReference: refund.reference, providerStatus: effectiveStatus, providerEvent: eventName, createdAt: now } },
    { upsert: true }
  );
  await db.collection("payment_events").updateOne(
    { key: `paystack:${refund.reference}:${eventName}:${effectiveStatus}` },
    { $setOnInsert: { key: `paystack:${refund.reference}:${eventName}:${effectiveStatus}`, provider: "paystack", reference: refund.reference, transactionReference, event: eventName, refundStatus: effectiveStatus, receivedAt: now } },
    { upsert: true }
  );

  return NextResponse.json({ ok: true });
}

async function postWebhook(request: Request) {
  // Bound the webhook body before buffering it for signature verification.
  // Paystack charge events need only a small JSON payload; reject oversized
  // requests even when Content-Length is missing or inaccurate.
  const maxWebhookBodyBytes = 256 * 1024;
  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && (contentLength < 0 || contentLength > maxWebhookBodyBytes)) {
    return new NextResponse("Payload Too Large", { status: 413 });
  }

  const reader = request.body?.getReader();
  if (!reader) return new NextResponse("Bad Request", { status: 400 });
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxWebhookBodyBytes) {
        await reader.cancel();
        return new NextResponse("Payload Too Large", { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  } finally {
    reader.releaseLock();
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const rawBody = new TextDecoder().decode(bodyBytes);

  if (!verifyPaystackSignature(rawBody, request.headers.get("x-paystack-signature"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  type PaystackWebhookData = {
    reference?: string;
    id?: number | string;
    transaction_reference?: string;
    refund_reference?: string | null;
    amount?: number | string;
    currency?: string;
  };
  let payload: { event?: string; data?: PaystackWebhookData };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  }
  const eventName = String(payload.event || "");
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return new NextResponse("Payment service not configured", { status: 503 });

  if (eventName.startsWith("refund.")) {
    return await handleRefundWebhook(eventName, payload.data || {}, await getDatabase());
  }

  const reference = payload.data?.reference;
  if (eventName !== "charge.success" || !reference) return NextResponse.json({ ok: true });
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

  // Retry non-success HTTP responses and inconclusive verification results.
  // A 404 can mean the transaction is not visible yet, so do not acknowledge it
  // as terminal based on HTTP status alone.
  if (!verifyResponse.ok) {
    return new NextResponse("Paystack transaction verification could not be completed", { status: 503 });
  }
  if (!verifyPayload?.status || !data?.status) {
    return new NextResponse("Paystack returned an inconclusive verification response", { status: 503 });
  }

  const client = await getMongoClient();
  const db = await getDatabase();


  // Terminal statuses must be reconciled against any existing order or campaign.
  // In particular, a reversal after payment must be visible to manual reviewers.
  // Keep each observation so a later event does not erase the earlier audit trail.
  if (["failed", "abandoned", "reversed"].includes(String(data.status).toLowerCase())) {
    const terminalStatus = String(data.status).toLowerCase();
    const reason = `webhook_verified_terminal_status_${terminalStatus}`;
    const [matchedOrder, matchedCampaign] = await Promise.all([
      db.collection("orders").findOne({ "payment.reference": reference, "payment.provider": "paystack" }, { projection: { _id: 1, status: 1, buyerId: 1, items: 1, "payment.status": 1, "financial.itemAllocations": 1, "financial.allocations.items": 1 } }),
      db.collection("advertising_campaigns").findOne({ "payment.reference": reference, "payment.provider": "paystack" }, { projection: { _id: 1 } })
    ]);
    const detectedAt = new Date();
    const observationKey = `${terminalStatus}:${reason}`;
    const observation = {
      observationKey,
      status: terminalStatus,
      reason,
      detectedAt,
      ...(matchedOrder ? { orderId: matchedOrder._id, orderStatusAtDetection: matchedOrder.status } : {}),
      ...(matchedCampaign ? { campaignId: matchedCampaign._id } : {})
    };
    // Use an update pipeline so legacy records with a non-array observations
    // field are normalized safely instead of causing $push to fail.
    await recordReconciliation(
      db,
      { reference, provider: "paystack" },
      [
        {
          $set: {
            reference: { $ifNull: ["$reference", reference] },
            provider: { $ifNull: ["$provider", "paystack"] },
            createdAt: { $ifNull: ["$createdAt", detectedAt] },
            reason,
            status: "manual_review",
            lastDetectedAt: detectedAt,
            ...(matchedOrder ? { orderId: matchedOrder._id } : {}),
            ...(matchedCampaign ? { campaignId: matchedCampaign._id } : {}),
            ...(terminalStatus === "reversed" && matchedOrder?.payment?.status === "paid"
              ? { reversalAfterOrderPaid: true }
              : {})
          }
        },
        {
          $set: {
            observations: {
              $let: {
                vars: {
                  existing: { $cond: [{ $isArray: "$observations" }, "$observations", []] }
                },
                in: {
                  $cond: [
                    {
                      $in: [
                        observationKey,
                        {
                          $map: {
                            input: "$$existing",
                            as: "item",
                            in: { $concat: ["$$item.status", ":", "$$item.reason"] }
                          }
                        }
                      ]
                    },
                    "$$existing",
                    { $concatArrays: ["$$existing", [observation]] }
                  ]
                }
              }
            }
          }
        }
      ],
      { upsert: true }
    );
    if (terminalStatus === "reversed" && matchedOrder?.payment?.status === "paid") {
      // Persist the reversal on the order itself as well as in reconciliation.
      // Updating orders.updatedAt invalidates any buyer-confirmation request
      // that read the order before this webhook recorded the reversal.
      const payoutHoldUpdate: Document = {
        $set: {
          "financial.sellerPayoutStatus": "held_pending_manual_review",
          updatedAt: detectedAt
        },
        $unset: { "financial.sellerPayoutEligibleAt": "" }
      };
      const payoutHoldOptions: { arrayFilters?: Document[] } = {};
      if (Array.isArray(matchedOrder.financial?.itemAllocations) && matchedOrder.financial.itemAllocations.length) {
        (payoutHoldUpdate.$set as Document)["financial.itemAllocations.$[allocation].payoutStatus"] = "held_pending_manual_review";
        (payoutHoldUpdate.$unset as Document)["financial.itemAllocations.$[allocation].payoutEligibleAt"] = "";
        payoutHoldOptions.arrayFilters = [{
          "allocation.payoutStatus": { $in: ["eligible_pending_settlement", "held_pending_delivery_confirmation"] }
        }];
      } else if (Array.isArray(matchedOrder.financial?.allocations?.items)) {
        (payoutHoldUpdate.$set as Document)["financial.allocations.items.$[allocation].payoutStatus"] = "held_pending_manual_review";
        (payoutHoldUpdate.$unset as Document)["financial.allocations.items.$[allocation].payoutEligibleAt"] = "";
        payoutHoldOptions.arrayFilters = [{
          "allocation.payoutStatus": { $in: ["eligible_pending_settlement", "held_pending_delivery_confirmation"] }
        }];
      }
      const holdSession = client.startSession();
      try {
        await holdSession.withTransaction(async () => {
          const heldOrder = await db.collection("orders").updateOne(
            { _id: matchedOrder._id, "payment.status": "paid" },
            payoutHoldUpdate,
            { ...payoutHoldOptions, session: holdSession }
          );
          if (heldOrder.matchedCount !== 1) return;
          await db.collection("financial_ledger").updateOne(
            { orderId: matchedOrder._id, type: "sale" },
            {
              $set: { sellerPayoutStatus: "held_pending_manual_review", updatedAt: detectedAt },
              $unset: { sellerPayoutEligibleAt: "" },
              $setOnInsert: { orderId: matchedOrder._id, type: "sale", createdAt: detectedAt }
            },
            { upsert: true, session: holdSession }
          );
          await holdSellerPayoutsForManualReview(db, matchedOrder._id, detectedAt, holdSession);
        });
      } finally {
        await holdSession.endSession();
      }
    }
    if (matchedOrder) {
      const orderId = matchedOrder._id.toString();
      const buyerMessage = terminalStatus === "reversed"
        ? `Paystack reported a payment reversal for order ${orderId}. The transaction has been flagged for reconciliation; please contact support if you need assistance.`
        : `Paystack reported that payment for order ${orderId} was ${terminalStatus}. No successful payment confirmation was recorded. If you believe you were charged, contact support before attempting another payment.`;
      if (matchedOrder.buyerId && (terminalStatus === "reversed" || matchedOrder.status !== "paid")) {
        await createOrderNotification(db, {
          recipientId: matchedOrder.buyerId,
          orderId,
          event: `payment_provider_status_${terminalStatus}`,
          title: terminalStatus === "reversed" ? "Payment reversal requires review" : "Payment was not completed",
          message: buyerMessage,
          metadata: { provider: "paystack", status: terminalStatus }
        });
      }
      if (terminalStatus === "reversed" && matchedOrder.payment?.status === "paid") {
        const sellerIds = new Map<string, string>();
        for (const item of (Array.isArray(matchedOrder.items) ? matchedOrder.items : [])) {
          const sellerId = String(item?.sellerId || "");
          if (ObjectId.isValid(sellerId)) sellerIds.set(sellerId, String(item?.sellerName || "Seller"));
        }
        for (const [sellerId, sellerName] of sellerIds) {
          await createOrderNotification(db, {
            recipientId: new ObjectId(sellerId),
            orderId,
            event: `payment_reversed_seller_${sellerId}`,
            title: "Payment reversal requires review",
            message: `A payment reversal was reported for order ${orderId}, which includes your products. The transaction is flagged for reconciliation; no payout action was initiated.`,
            metadata: { provider: "paystack", status: terminalStatus, sellerName }
          });
        }
      }
    }
    return NextResponse.json({ ok: true });
  }

  // Pending or unknown states may become successful later. Ask Paystack to retry.
  if (String(data.status).toLowerCase() !== "success") {
    return new NextResponse("Paystack transaction status is not final; retry verification", { status: 503 });
  }

  // A success response with contradictory details is not safe to apply. Record
  // the anomaly idempotently before acknowledging it, rather than silently drop it.
  if (String(data.reference) !== reference || !Number.isFinite(Number(data.amount)) ||
      String(data.currency).toUpperCase() !== "GHS") {
    await recordReconciliation(db,
      { reference, provider: "paystack" },
      { $setOnInsert: {
        reference,
        provider: "paystack",
        reason: "verified_webhook_transaction_details_mismatch",
        status: "manual_review",
        detectedAt: new Date()
      } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }
  const order = await db.collection("orders").findOne({ "payment.reference": reference, "payment.provider": "paystack" });
  if (order) {
    if (!["pending_payment", "paid"].includes(String(order.status))) {
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "late_payment_after_order_cancellation", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const items = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
    let expectedTotal: number;
    try {
      expectedTotal = calculateOrderPayableTotal(order as unknown as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number });
    } catch {
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        {
          $setOnInsert: {
            reference,
            provider: "paystack",
            orderId: order._id,
            reason: "verified_payment_order_total_calculation_failed",
            status: "manual_review",
            detectedAt: new Date()
          }
        },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const savedOrderFeeBps = order.platformFeeBps == null ? undefined : Number(order.platformFeeBps);
    const expectedFee = calculateOrderPlatformFee(items, savedOrderFeeBps);
    const expectedAmount = amountToSubunit(expectedTotal);
    const verifiedAmount = Number(data.amount);
    if (Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
        Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
        !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 ||
        !Number.isSafeInteger(verifiedAmount) || verifiedAmount <= 0 ||
        verifiedAmount !== expectedAmount ||
        String(data.currency).toUpperCase() !== String(order.currency).toUpperCase()) {
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "verified_payment_order_totals_mismatch", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const transactionId = Number(data.id);
    if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
      await recordReconciliation(db,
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
      await recordReconciliation(db,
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
    if (!campaign) {
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        {
          $setOnInsert: {
            reference,
            provider: "paystack",
            reason: "verified_payment_reference_has_no_matching_order_or_campaign",
            status: "manual_review",
            detectedAt: new Date()
          }
        },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const expectedAmount = amountToSubunit(Number(campaign.payment?.amount));
    const verifiedAmount = Number(data.amount);
    if (!Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 ||
        !Number.isSafeInteger(verifiedAmount) || verifiedAmount <= 0 ||
        verifiedAmount !== expectedAmount ||
        String(campaign.payment?.currency || "GHS").toUpperCase() !== String(data.currency).toUpperCase()) {
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "verified_campaign_payment_amount_mismatch", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }

    const campaignTransactionId = Number(data.id);
    if (!Number.isSafeInteger(campaignTransactionId) || campaignTransactionId <= 0) {
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "verified_campaign_payment_missing_valid_transaction_id", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }

    // Webhook completion must apply the same approval and launch checks as the
    // browser verification path, even if the advertiser closes the checkout tab.
    const application = await db.collection("advertiser_applications").findOne({
      _id: campaign.advertiserApplicationId,
      userId: campaign.advertiserUserId,
      status: "approved"
    });
    const applicationApproved = Boolean(application);
    const startAt = new Date(campaign.startAt);
    const endAt = new Date(campaign.endAt);
    const allowedPlacements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
    const validDates = !Number.isNaN(startAt.getTime()) && !Number.isNaN(endAt.getTime()) && endAt > startAt && endAt > new Date();
    const validCreative = campaign.placement === "top_strip"
      ? typeof campaign.creativeText === "string" && Boolean(campaign.creativeText.trim()) && campaign.creativeText.length <= 180 && !(typeof campaign.creativeUrl === "string" && campaign.creativeUrl)
      : typeof campaign.creativeUrl === "string" && /^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(campaign.creativeUrl) && campaign.creativeUrl.length <= 5_600_000;
    const eligible = campaign.status === "approved" && applicationApproved &&
      allowedPlacements.includes(String(campaign.placement)) && validDates && validCreative;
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
      await recordReconciliation(db,
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "paid_campaign_failed_automated_eligibility_checks", status: "manual_review", detectedAt: now } },
        { upsert: true }
      );
    }
    const campaignUpdate = await campaigns.updateOne(
      {
        _id: campaign._id,
        "payment.reference": reference,
        "payment.provider": "paystack",
        billingStatus: { $ne: "paid" },
        // Do not activate a campaign if its review state changed after checks.
        status: eligible ? "approved" : campaign.status
      },
      { $set: set }
    );

    // A verified payment is not considered applied until the persisted record
    // confirms the provider reference, transaction ID, paid state, and expected
    // campaign status. This also handles a concurrent update that matched no row.
    const persistedCampaign = await campaigns.findOne({
      _id: campaign._id,
      "payment.reference": reference,
      "payment.provider": "paystack"
    });
    const paymentRecorded =
      persistedCampaign?.billingStatus === "paid" &&
      persistedCampaign?.payment?.status === "paid" &&
      persistedCampaign?.payment?.reference === reference &&
      String(persistedCampaign?.payment?.transactionId || "") === String(campaignTransactionId);
    const expectedCampaignStatus = eligible
      ? nextStatus
      : String(campaign.status);
    const campaignStateConfirmed =
      paymentRecorded &&
      String(persistedCampaign?.status || "") === expectedCampaignStatus;

    if (!campaignStateConfirmed) {
      await recordReconciliation(
        db,
        { reference, provider: "paystack" },
        {
          $set: {
            campaignId: campaign._id,
            reason: "verified_campaign_payment_state_mismatch_after_webhook_update",
            status: "manual_review",
            detectedAt: new Date(),
            expectedCampaignStatus,
            observedCampaignStatus: persistedCampaign?.status ?? null,
            paymentRecorded,
            updateMatched: campaignUpdate.matchedCount === 1
          },
          $setOnInsert: { reference, provider: "paystack" }
        },
        { upsert: true }
      );
      // Reconciliation is durable; acknowledge the verified event to avoid
      // repeated webhook deliveries from masking the required manual review.
      return NextResponse.json({ ok: true, manualReview: true });
    }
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

async function recordReconciliation(
  db: Db,
  filter: Document,
  update: Document | Document[],
  options: { upsert: boolean }
) {
  try {
    await db.collection("payment_reconciliation").updateOne(filter, update, options);
  } catch {
    throw new ReconciliationWriteError();
  }
}

class ReconciliationWriteError extends Error {
  constructor() {
    super("PAYMENT_RECONCILIATION_WRITE_FAILED");
    this.name = "ReconciliationWriteError";
  }
}

export async function POST(request: Request) {
  try {
    return await postWebhook(request);
  } catch (error) {
    if (error instanceof ReconciliationWriteError) {
      return new NextResponse("Payment reconciliation temporarily unavailable", { status: 503 });
    }
    throw error;
  }
}
