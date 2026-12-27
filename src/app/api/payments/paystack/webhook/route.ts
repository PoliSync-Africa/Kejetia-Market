import { NextResponse } from "next/server";
import { applyVerifiedVendorPayment, expectedPaymentAmountSubunit } from "@/lib/vendor-subscription-pricing.mjs";
import { ObjectId } from "mongodb";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";
import { createVendorBillingNotification } from "@/lib/vendor-billing-notifications";
import { storePendingVendorCardAuthorization } from "@/lib/vendor-card-auto-renewal.mjs";
import { holdSellerPayoutsForManualReview } from "@/lib/seller-payout-accounting";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid, verifyPaystackSignature } from "@/lib/payments";
import type { Db, Document } from "mongodb";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { isValidStoredCampaignCreative } from "@/lib/campaign-media";
import { isBoostCampaign } from "@/lib/kejetia-assist-rules.mjs";
import { recordBusinessEvent } from "@/lib/business-events";
import { recordAdvertisingPaymentLedger } from "@/lib/advertising-payment-ledger";
import { activateVerifiedJobsPayment } from "@/lib/jobs-careers-activation.mjs";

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

  let payload: {
    event?: string;
    data?: {
      reference?: string;
      id?: number;
      refund_reference?: string | null;
      transaction_reference?: string;
      status?: string;
      amount?: string | number;
      currency?: string;
      authorization?: { authorization_code?: string; reusable?: boolean; channel?: string; last4?: string; exp_month?: string | number; exp_year?: string | number };
    };
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  }

  const refundEvents: Record<string, string> = {
    "refund.pending": "pending",
    "refund.processing": "processing",
    "refund.needs-attention": "needs-attention",
    "refund.processed": "processed",
    "refund.failed": "failed"
  };
  const incomingRefundStatus = payload.event ? refundEvents[payload.event] : undefined;
  if (incomingRefundStatus) {
    const refundReference = String(payload.data?.refund_reference || payload.data?.reference || "").trim();
    const transactionReference = String(payload.data?.transaction_reference || "").trim();
    const eventAmount = Number(payload.data?.amount);
    if (!refundReference && !transactionReference) return new NextResponse("Refund reference missing", { status: 400 });
    const client = await getMongoClient();
    const db = await getDatabase();
    const refunds = db.collection("payment_refunds");
    const session = client.startSession();
    try {
      let found = false;
      let ambiguous = false;
      let mismatch = false;
      await session.withTransaction(async () => {
        found = false;
        ambiguous = false;
        mismatch = false;
        let refund = refundReference ? await refunds.findOne({ reference: refundReference }, { session }) : null;
        // Some Paystack refund events omit refund_reference. Fall back only when
        // transaction reference + amount identifies exactly one active local refund.
        if (!refund && transactionReference && Number.isSafeInteger(eventAmount) && eventAmount > 0) {
          const candidates = await refunds.find({
            providerTransactionReference: transactionReference,
            amountSubunit: eventAmount,
            status: { $in: ["initiating", "pending", "processing", "needs-attention", "reconciliation_required"] }
          }, { session, projection: { _id: 1, reference: 1, status: 1, orderId: 1, amountSubunit: 1 } }).limit(2).toArray();
          if (candidates.length > 1) { ambiguous = true; return; }
          refund = candidates[0] || null;
        }
        if (!refund) return;
        // A signed webhook is not sufficient on its own: bind the event's
        // amount and currency to the exact local refund before changing money state.
        const refundAmount = Number(refund.amountSubunit);
        const refundCurrency = String(refund.currency || "GHS").toUpperCase();
        const eventCurrency = String(payload.data?.currency || "").toUpperCase();
        if (!Number.isSafeInteger(eventAmount) || eventAmount <= 0 ||
            eventAmount !== refundAmount || !eventCurrency || eventCurrency !== refundCurrency) {
          mismatch = true;
          return;
        }
        found = true;
        const previousStatus = String(refund.status || "");
        if (previousStatus === incomingRefundStatus) return;
        if (previousStatus === "failed" || previousStatus === "processed") return;
        const now = new Date();
        const changed = await refunds.updateOne(
          { _id: refund._id, status: previousStatus },
          { $set: { status: incomingRefundStatus, providerStatus: incomingRefundStatus, webhookUpdatedAt: now, updatedAt: now } },
          { session }
        );
        if (changed.modifiedCount !== 1) return;

        const orderId = refund.orderId instanceof ObjectId ? refund.orderId : ObjectId.isValid(String(refund.orderId)) ? new ObjectId(String(refund.orderId)) : null;
        if (!orderId) throw new Error("Refund record has invalid orderId");
        const amountSubunit = Number(refund.amountSubunit);
        if (!Number.isSafeInteger(amountSubunit) || amountSubunit <= 0) throw new Error("Refund record has invalid amount");

        if (incomingRefundStatus === "failed" && previousStatus !== "failed") {
          await db.collection("orders").updateOne(
            { _id: orderId },
            { $inc: { "refunds.committedSubunit": -amountSubunit }, $set: { "refunds.updatedAt": now, updatedAt: now } },
            { session }
          );
        }
        if (incomingRefundStatus === "processed" && previousStatus !== "processed") {
          const order = await db.collection("orders").findOne({ _id: orderId }, { session, projection: { total: 1, "refunds.totalRefundedSubunit": 1, "refunds.committedSubunit": 1 } });
          if (!order) throw new Error("Refund order missing");
          const totalRefundedSubunit = Number(order.refunds?.totalRefundedSubunit || 0) + amountSubunit;
          const totalSubunit = amountToSubunit(Number(order.total));
          await db.collection("orders").updateOne(
            { _id: orderId },
            { $set: {
              "refunds.totalRefundedSubunit": totalRefundedSubunit,
              "refunds.updatedAt": now,
              ...(Number.isSafeInteger(totalSubunit) && totalRefundedSubunit >= totalSubunit
                ? { status: "refunded", "payment.status": "refunded" }
                : {}),
              updatedAt: now
            } },
            { session }
          );
        }
        await db.collection("admin_audit_log").insertOne({
          actorId: "paystack-webhook",
          actorType: "provider",
          action: "payment_refund_status_updated",
          targetType: "payment_refund",
          targetId: refund._id,
          orderId,
          refundReference: String(refund.reference || refundReference),
          previousStatus,
          status: incomingRefundStatus,
          providerEvent: payload.event,
          createdAt: now,
          financialTransferInitiated: false
        }, { session });
      });
      if (ambiguous) return new NextResponse("Refund event matches multiple local requests; manual reconciliation is required", { status: 503 });
      if (mismatch) return new NextResponse("Refund amount or currency does not match the local record", { status: 409 });
      if (!found) {
        // A provider webhook may arrive before the local request response was
        // persisted. Keep it retryable so the record can be reconciled safely.
        return new NextResponse("Refund record not found yet", { status: 503 });
      }
      return NextResponse.json({ ok: true });
    } catch (error) {
      console.error("Paystack refund webhook could not be applied:", error);
      return new NextResponse("Refund status could not be saved", { status: 503 });
    } finally {
      await session.endSession();
    }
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
    customer?: { email?: string };
    paid_at?: string;
    channel?: string;
    authorization?: { authorization_code?: string; reusable?: boolean; channel?: string; last4?: string; exp_month?: string | number; exp_year?: string | number };
  } } | null;
  try {
    verifyResponse = await fetch(getPaystackApiUrl(`/transaction/verify/${encodeURIComponent(reference)}`), {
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

  if (/^jobs-(seeker|hirer)-[a-f0-9]{24}-[a-f0-9]{10}$/i.test(String(reference))) {
    const jobPayments = db.collection("job_careers_payments");
    const jobPayment = await jobPayments.findOne({ reference });
    if (!jobPayment) return new NextResponse("Jobs & Careers payment record not found yet", { status: 503 });
    if (data.reference !== reference) return new NextResponse("Verified transaction reference does not match", { status: 409 });
    const verifiedStatus = String(data.status).toLowerCase();

    if (verifiedStatus === "success") {
      try {
        await activateVerifiedJobsPayment({ db, client, payment: jobPayment, transaction: data });
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (["JOBS_PAYMENT_VERIFICATION_MISMATCH", "JOBS_PAYMENT_RECORD_INVALID", "JOBS_DRAFTS_CHANGED", "JOBS_PROFILE_INCOMPLETE", "JOBS_VACANCY_INCOMPLETE", "JOBS_PAYMENT_TYPE_INVALID", "JOBS_RENEWAL_AUTHORIZATION_MISSING", "JOBS_RENEWAL_TARGET_INVALID", "JOBS_RENEWAL_TARGET_CHANGED"].includes(code)) {
          await jobPayments.updateOne({ _id: jobPayment._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } }, {
            $set: { status: "manual_review", providerStatus: "success_activation_blocked", lastVerifiedAt: new Date(), updatedAt: new Date() }
          });
          await db.collection("payment_reconciliation").updateOne(
            { reference, provider: "paystack" },
            { $setOnInsert: { reference, provider: "paystack", reason: "jobs_careers_webhook_activation_blocked", status: "manual_review", detectedAt: new Date(), userId: jobPayment.userId } },
            { upsert: true }
          );
          try {
            await db.collection("admin_audit_log").insertOne({
              action: "jobs_careers_payment_manual_review",
              actorRole: "system_webhook",
              targetType: "jobs_careers_payment",
              targetId: jobPayment._id,
              reason: code,
              createdAt: new Date()
            });
          } catch { /* Reconciliation record is the durable fallback. */ }
          return NextResponse.json({ ok: true, jobsCareers: true, manualReview: true });
        }
        console.error("Jobs & Careers payment activation failed:", error);
        return new NextResponse("Jobs & Careers activation temporarily unavailable", { status: 503 });
      }
      try {
        await db.collection("payment_events").updateOne(
          { key: `paystack:${reference}:${payload.event}` },
          { $setOnInsert: { key: `paystack:${reference}:${payload.event}`, provider: "paystack", reference, receivedAt: new Date() } },
          { upsert: true }
        );
      } catch { /* Payment activation is already committed; event logging is best-effort. */ }
      return NextResponse.json({ ok: true, jobsCareers: true });
    }

    if (["failed", "abandoned"].includes(verifiedStatus)) {
      await jobPayments.updateOne(
        { _id: jobPayment._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } },
        { $set: { status: "failed", providerStatus: verifiedStatus, lastVerifiedAt: new Date(), updatedAt: new Date() } }
      );
      return NextResponse.json({ ok: true, jobsCareers: true, status: verifiedStatus });
    }

    if (verifiedStatus === "reversed") {
      if (Number(data.amount) !== Number(jobPayment.amountSubunit) || String(data.currency || "").toUpperCase() !== "GHS") {
        await jobPayments.updateOne({ _id: jobPayment._id }, { $set: { status: "manual_review", providerStatus: "reversal_details_mismatch", updatedAt: new Date() } });
        await db.collection("payment_reconciliation").updateOne(
          { reference, provider: "paystack" },
          { $setOnInsert: { reference, provider: "paystack", reason: "jobs_careers_reversal_details_mismatch", status: "manual_review", detectedAt: new Date(), userId: jobPayment.userId } },
          { upsert: true }
        );
        return NextResponse.json({ ok: true, jobsCareers: true, manualReview: true });
      }
      const session = client.startSession();
      try {
        await session.withTransaction(async () => {
          await jobPayments.updateOne({ _id: jobPayment._id }, { $set: { status: "reversed", providerStatus: "reversed", reversedAt: new Date(), updatedAt: new Date() } }, { session });
          await db.collection("job_vacancies").updateMany(
            { paymentReference: reference, status: "published" },
            { $set: { status: "payment_reversed", updatedAt: new Date() } },
            { session }
          );
          await db.collection("job_seeker_profiles").updateMany(
            { paymentReference: reference, status: "active" },
            { $set: { status: "payment_reversed", discoverable: false, updatedAt: new Date() } },
            { session }
          );
          await db.collection("payment_reconciliation").updateOne(
            { reference, provider: "paystack" },
            { $setOnInsert: { reference, provider: "paystack", reason: "jobs_careers_payment_reversed", status: "manual_review", detectedAt: new Date(), userId: jobPayment.userId } },
            { upsert: true, session }
          );
          await db.collection("admin_audit_log").insertOne({
            action: "jobs_careers_payment_reversed",
            actorRole: "system_webhook",
            targetType: "jobs_careers_payment",
            targetId: jobPayment._id,
            reason: "Verified Paystack reversal",
            createdAt: new Date()
          }, { session });
        });
      } catch (error) {
        console.error("Jobs & Careers reversal could not be applied:", error);
        return new NextResponse("Jobs & Careers reversal temporarily unavailable", { status: 503 });
      } finally { await session.endSession(); }
      return NextResponse.json({ ok: true, jobsCareers: true, status: "reversed" });
    }

    return new NextResponse("Jobs & Careers transaction status is inconclusive", { status: 503 });
  }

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
  if (reference.startsWith("vendor-sub-")) {
    const payments = db.collection("vendor_subscription_payments");
    const payment = await payments.findOne({ reference, provider: "paystack" });
    if (!payment) {
      await recordReconciliation(db, { reference, provider: "paystack" }, {
        $setOnInsert: { reference, provider: "paystack", reason: "vendor_subscription_webhook_without_local_payment", status: "manual_review", detectedAt: new Date() }
      }, { upsert: true });
      return NextResponse.json({ ok: true, manualReview: true });
    }
    const subscriptionPlan = payment.plan === "yearly" ? "yearly" : "monthly";
    const expectedSubscriptionAmount = expectedPaymentAmountSubunit(payment);
    if (Number(data.amount) !== expectedSubscriptionAmount || String(data.currency || "").toUpperCase() !== "GHS" ||
        Number(payment.amountSubunit) !== expectedSubscriptionAmount || String(payment.currency || "").toUpperCase() !== "GHS") {
      await payments.updateOne({ _id: payment._id, status: { $ne: "paid" } }, {
        $set: { status: "manual_review", mismatchDetectedAt: new Date(), verifiedAmountSubunit: data.amount ?? null, verifiedCurrency: data.currency ?? null, updatedAt: new Date() }
      });
      await recordReconciliation(db, { reference, provider: "paystack" }, {
        $setOnInsert: { reference, provider: "paystack", reason: "vendor_subscription_amount_currency_mismatch", status: "manual_review", detectedAt: new Date() }
      }, { upsert: true });
      return NextResponse.json({ ok: true, manualReview: true });
    }
    if (payment.status === "paid") {
      try {
        await storePendingVendorCardAuthorization({ db, userId: payment.userId, payment, authorization: data.authorization, now: new Date() });
      } catch (error) {
        console.error("Could not securely stage vendor card auto-renewal authorization:", error instanceof Error ? error.message : "unknown error");
      }
      const profile = await db.collection("seller_profiles").findOne({ userId: payment.userId, status: "approved" }, { projection: { "vendorSubscription.currentPeriodEndAt": 1 } });
      await createVendorBillingNotification(db, { userId: payment.userId, reference, amountGhs: Number(payment.amountSubunit) / 100, plan: subscriptionPlan, periodEndAt: profile?.vendorSubscription?.currentPeriodEndAt });
      return NextResponse.json({ ok: true });
    }
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await payments.findOne({ _id: payment._id }, { session });
        if (!current || current.status === "paid") return;
        if (!["pending", "initializing", "initialization_unknown"].includes(String(current.status))) throw new Error("VENDOR_SUBSCRIPTION_PAYMENT_NOT_PAYABLE");
        const profile = await db.collection("seller_profiles").findOne({ userId: payment.userId, status: "approved" }, { session, projection: { vendorSubscription: 1 } });
        if (!profile) throw new Error("APPROVED_VENDOR_PROFILE_NOT_FOUND");
        const now = new Date();
        const applied = applyVerifiedVendorPayment(profile.vendorSubscription, { plan: subscriptionPlan, pricingTier: current.pricingTier, reference }, now);
        if (!applied.ok) throw new Error("INTRODUCTORY_ENTITLEMENT_UNAVAILABLE");
        const { periodStartAt, periodEndAt } = applied;
        const paymentUpdate = await payments.updateOne({ _id: payment._id, status: current.status }, {
          $set: { status: "paid", paidAt: now, providerTransactionId: String(data.id || ""), verifiedAmountSubunit: expectedSubscriptionAmount, verifiedCurrency: "GHS", updatedAt: now }
        }, { session });
        if (paymentUpdate.modifiedCount !== 1) throw new Error("VENDOR_SUBSCRIPTION_PAYMENT_CONFLICT");
        const profileUpdate = await db.collection("seller_profiles").updateOne({ userId: payment.userId, status: "approved" }, {
          $set: applied.set,
          $unset: { "vendorSubscription.transitionPeriod": "", "vendorSubscription.transitionStartedAt": "", "vendorSubscription.transitionIssuedBy": "" }
        }, { session });
        if (profileUpdate.matchedCount !== 1) throw new Error("VENDOR_SUBSCRIPTION_UPDATE_CONFLICT");
        // Keep webhook and callback renewal behavior consistent. Restore only
        // listings explicitly marked as deactivated by subscription expiry.
        await db.collection("products").updateMany(
          { sellerId: String(payment.userId), status: "inactive", subscriptionDeactivatedAt: { $exists: true } },
          { $set: { status: "active", updatedAt: now }, $unset: { subscriptionDeactivatedAt: "" } },
          { session }
        );
        await db.collection("admin_audit_log").insertOne({
          action: "vendor_subscription_payment_verified", actorId: payment.userId, actorRole: "system_webhook",
          targetType: "vendor_subscription", targetId: payment.userId, reference, amountGhs: expectedSubscriptionAmount / 100, plan: subscriptionPlan, pricingTier: applied.tier,
          currency: "GHS", periodStartAt, periodEndAt, createdAt: now
        }, { session });
      });
    } catch (error) {
      if (error instanceof Error && error.message === "INTRODUCTORY_ENTITLEMENT_UNAVAILABLE") {
        // Paid at the introductory price after that month's entitlement ended:
        // never activate automatically; an administrator decides.
        await payments.updateOne({ _id: payment._id, status: { $ne: "paid" } }, {
          $set: { status: "manual_review", mismatchDetectedAt: new Date(), mismatchReason: "introductory_entitlement_unavailable", verifiedAmountSubunit: expectedSubscriptionAmount, verifiedCurrency: "GHS", updatedAt: new Date() }
        });
        await recordReconciliation(db, { reference, provider: "paystack" }, {
          $setOnInsert: { reference, provider: "paystack", reason: "vendor_subscription_introductory_entitlement_unavailable", status: "manual_review", detectedAt: new Date() }
        }, { upsert: true });
        return NextResponse.json({ ok: true, manualReview: true });
      }
      console.error("Vendor subscription webhook could not be applied:", error);
      return new NextResponse("Vendor subscription payment requires retry or manual reconciliation", { status: 503 });
    } finally {
      await session.endSession();
    }
    try {
      const verifiedPayment = await payments.findOne({ _id: payment._id });
      await storePendingVendorCardAuthorization({ db, userId: payment.userId, payment: verifiedPayment, authorization: data.authorization, now: new Date() });
    } catch (error) {
      console.error("Could not securely stage vendor card auto-renewal authorization:", error instanceof Error ? error.message : "unknown error");
    }
    const paidProfile = await db.collection("seller_profiles").findOne({ userId: payment.userId, status: "approved" }, { projection: { "vendorSubscription.currentPeriodEndAt": 1 } });
    await createVendorBillingNotification(db, { userId: payment.userId, reference, amountGhs: Number(payment.amountSubunit) / 100, plan: subscriptionPlan, periodEndAt: paidProfile?.vendorSubscription?.currentPeriodEndAt });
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

    try {
      await recordAdvertisingPaymentLedger(db, {
        campaignId: campaign._id,
        advertiserUserId: campaign.advertiserUserId,
        provider: "paystack",
        reference,
        transactionId: String(campaignTransactionId),
        amountSubunit: verifiedAmount,
        currency: String(data.currency).toUpperCase(),
        verifiedAt: new Date()
      });
    } catch {
      await recordReconciliation(
        db,
        { reference, provider: "paystack" },
        {
          $set: {
            campaignId: campaign._id,
            reason: "advertising_billing_ledger_write_or_conflict",
            status: "manual_review",
            detectedAt: new Date(),
            expectedAmount: campaign.payment?.amount,
            verifiedAmount,
            verifiedCurrency: String(data.currency).toUpperCase(),
            transactionId: String(campaignTransactionId)
          },
          $setOnInsert: { reference, provider: "paystack" }
        },
        { upsert: true }
      );
      return new NextResponse("Verified advertising payment requires ledger reconciliation", { status: 503 });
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
      : isBoostCampaign(campaign) || (typeof campaign.creativeUrl === "string" && isValidStoredCampaignCreative(campaign.creativeUrl, String(campaign.advertiserUserId)));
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
        billingStatus: "payment_pending",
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
    if (paymentRecorded) await recordBusinessEvent(db, "payment_confirmation", `payment_confirmation:${campaign._id.toString()}`, { method: "paystack", placement: String(campaign.placement || ""), amount: typeof campaign.budget === "number" ? campaign.budget : undefined, campaignId: campaign._id.toString() });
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
