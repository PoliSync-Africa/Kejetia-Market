import { NextResponse } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { amountToSubunit } from "@/lib/payments";
import { initiateOrRecoverPaystackRefund, type PaystackRefundRequest } from "@/lib/paystack-refunds";

export const dynamic = "force-dynamic";
const ACTIVE_STATES = ["open", "pending", "under_review", "escalated"];
const REVIEW_DECISIONS = ["under_review", "resolved_seller", "resolved_buyer"];

let refundIndexesPromise: Promise<void> | null = null;
async function ensureRefundIndexes(db: Db) {
  if (!refundIndexesPromise) {
    refundIndexesPromise = Promise.all([
      db.collection("payment_refunds").createIndex({ provider: 1, reference: 1 }, { unique: true, name: "payment_refunds_provider_reference" }),
      db.collection("payment_refunds").createIndex({ disputeId: 1 }, { unique: true, name: "payment_refunds_dispute_id" })
    ]).then(() => undefined).catch((error) => {
      refundIndexesPromise = null;
      throw error;
    });
  }
  await refundIndexesPromise;
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const items = await db.collection("order_disputes")
    .find({ status: { $in: [...ACTIVE_STATES, "resolved_buyer"] } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  const [orders, refunds] = await Promise.all([
    db.collection("orders").find(
      { _id: { $in: items.map((item) => item.orderId).filter((value) => value instanceof ObjectId) } },
      { projection: { total: 1, currency: 1, payment: 1 } }
    ).toArray(),
    db.collection("payment_refunds").find(
      { disputeId: { $in: items.map((item) => item._id) } },
      { projection: { disputeId: 1, reference: 1, status: 1, amount: 1, currency: 1, providerRefundId: 1 } }
    ).toArray()
  ]);
  const ordersById = new Map(orders.map((order) => [String(order._id), order]));
  const refundsByCase = new Map(refunds.map((refund) => [String(refund.disputeId), refund]));
  const enrichedItems = items.map((item) => {
    const order = ordersById.get(String(item.orderId));
    const refund = refundsByCase.get(String(item._id));
    return {
      ...item,
      orderSummary: order ? {
        total: Number(order.total),
        currency: String(order.currency || "GHS"),
        paymentProvider: String(order.payment?.provider || ""),
        paymentStatus: String(order.payment?.status || "")
      } : null,
      refundStatus: refund ? String(refund.status) : item.status === "resolved_buyer" ? "missing" : null,
      refundReference: refund?.reference ?? item.refundReference ?? null,
      refundAmount: refund ? Number(refund.amount) : order ? Number(order.total) : null,
      refundCurrency: refund ? String(refund.currency || "GHS") : order ? String(order.currency || "GHS") : null,
      providerRefundId: refund?.providerRefundId ?? null
    };
  });
  return NextResponse.json({ items: enrichedItems }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid dispute decision." }, { status: 400 });
  }
  const body = parsed.value as Record<string, unknown>;
  const caseId = typeof body.caseId === "string" ? body.caseId : "";
  const decision = typeof body.decision === "string" ? body.decision : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!ObjectId.isValid(caseId) || !REVIEW_DECISIONS.includes(decision)) {
    return NextResponse.json({ error: "Select a valid dispute case and decision." }, { status: 400 });
  }
  if (reason.length < 10 || reason.length > 1000) {
    return NextResponse.json({ error: "Provide a decision reason between 10 and 1,000 characters." }, { status: 400 });
  }

  if (decision === "resolved_buyer" && !process.env.PAYSTACK_SECRET_KEY) {
    return NextResponse.json({ error: "Paystack refunds are not configured. No dispute decision was saved." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const client = await getMongoClient();
  const db = await getDatabase();
  if (decision === "resolved_buyer") {
    try {
      await ensureRefundIndexes(db);
    } catch {
      return NextResponse.json({ error: "Refund records are unavailable. No dispute decision was saved." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  const session = client.startSession();
  const id = new ObjectId(caseId);
  const now = new Date();
  const outcome: { value: "saved" | "not_found" | "conflict" | "refund_unavailable" } = { value: "conflict" };
  let refundRequest: PaystackRefundRequest | null = null;
  let refundOrderId: ObjectId | null = null;
  let refundUnavailableMessage = "This order does not have a verified, eligible Paystack payment for an automatic refund. No dispute decision was saved; reconcile the payment manually.";
  const disputes = db.collection<{ _id: ObjectId; orderId: ObjectId; status: string; history?: Array<{ status: string; actorId: string; note: string; createdAt: Date }> }>("order_disputes");
  try {
    await session.withTransaction(async () => {
      outcome.value = "conflict";
      refundRequest = null;
      refundOrderId = null;
      refundUnavailableMessage = "This order does not have a verified, eligible Paystack payment for an automatic refund. No dispute decision was saved; reconcile the payment manually.";
      const dispute = await disputes.findOne({ _id: id }, { session });
      if (!dispute) { outcome.value = "not_found"; return; }
      if (!ACTIVE_STATES.includes(String(dispute.status))) { outcome.value = "conflict"; return; }
      const order = await db.collection("orders").findOne({ _id: dispute.orderId }, { session });
      if (!order) { outcome.value = "not_found"; return; }

      if (decision === "resolved_buyer") {
        const payment = order.payment || {};
        const transactionId = typeof payment.transactionId === "string" ? payment.transactionId.trim() : String(payment.transactionId ?? "").trim();
        const transactionReference = typeof payment.reference === "string" ? payment.reference.trim() : "";
        const amountSubunit = amountToSubunit(Number(order.total));
        if (
          payment.provider !== "paystack" ||
          payment.status !== "paid" ||
          order.status === "cancelled" ||
          order.status === "refunded" ||
          !transactionReference ||
          !/^\\d+$/.test(transactionId) ||
          !Number.isSafeInteger(Number(transactionId)) ||
          Number(transactionId) <= 0 ||
          String(order.currency || "").toUpperCase() !== "GHS" ||
          !Number.isSafeInteger(amountSubunit) ||
          amountSubunit <= 0
        ) {
          outcome.value = "refund_unavailable";
          return;
        }

        const payoutAlreadySent = await db.collection("seller_payouts").countDocuments({
          orderId: order._id,
          status: { $in: ["paid", "released", "transferred", "settled"] }
        }, { session });
        if (payoutAlreadySent > 0) {
          refundUnavailableMessage = "Seller payout funds have already been released. No automatic refund was submitted; reconcile seller recovery and the buyer refund together.";
          outcome.value = "refund_unavailable";
          return;
        }

        const reference = `KMREFUND_${order._id.toString()}_${id.toString()}`;
        const existingRefund = await db.collection("payment_refunds").findOne({ disputeId: id }, { session });
        if (existingRefund && (
          existingRefund.reference !== reference ||
          existingRefund.transactionReference !== transactionReference ||
          Number(existingRefund.amountSubunit) !== amountSubunit
        )) {
          outcome.value = "conflict";
          return;
        }
        refundRequest = {
          reference,
          transactionReference,
          transactionId,
          amountSubunit,
          currency: "GHS",
          customerNote: "Your refund has been approved following a marketplace dispute decision. The payment provider will confirm its status.",
          merchantNote: `Kejetia dispute ${caseId}: ${reason.slice(0, 350)}`
        };
        refundOrderId = order._id;
        if (!existingRefund) {
          await db.collection("payment_refunds").insertOne({
            provider: "paystack",
            reference,
            disputeId: id,
            orderId: order._id,
            transactionReference,
            transactionId,
            amountSubunit,
            amount: Number(order.total),
            currency: "GHS",
            status: "requested",
            requestedBy: admin._id,
            requestedAt: now,
            createdAt: now,
            updatedAt: now
          }, { session });
        }
      }

      const update = await db.collection("orders").updateOne(
        {
          _id: dispute.orderId,
          updatedAt: order.updatedAt ?? null,
          $and: [
            { $or: [{ "dispute.status": { $exists: false } }, { "dispute.status": { $in: ACTIVE_STATES } }] },
            { $or: [{ disputeStatus: { $exists: false } }, { disputeStatus: { $in: ACTIVE_STATES } }] }
          ]
        },
        {
          $set: {
            "dispute.status": decision,
            "dispute.updatedAt": now,
            "dispute.reviewedBy": admin._id,
            "dispute.resolutionNote": reason,
            disputeStatus: decision,
            updatedAt: now,
            ...(decision === "resolved_buyer" ? {
              "financial.sellerPayoutStatus": "held_pending_manual_review",
              "financial.payoutHoldReason": "dispute_resolved_for_buyer_pending_refund",
              "financial.refundStatus": "requested",
              "financial.refundReference": refundRequest?.reference
            } : {})
          }
        },
        { session }
      );
      if (update.modifiedCount !== 1) { outcome.value = "conflict"; return; }
      if (decision === "resolved_buyer") {
        const reversibleStatuses = ["held", "held_pending_delivery_confirmation", "eligible", "eligible_pending_settlement", "processing"];
        await db.collection("seller_payouts").updateMany(
          { orderId: dispute.orderId, status: { $in: reversibleStatuses } },
          {
            $set: { status: "held_pending_manual_review", blockedReason: "dispute_resolved_for_buyer_pending_refund", updatedAt: now },
            $unset: { payoutEligibleAt: "" }
          },
          { session }
        );
        const allocationFilters = [{ "allocation.payoutStatus": { $in: ["held_pending_delivery_confirmation", "eligible_pending_settlement"] } }];
        if (Array.isArray(order.financial?.itemAllocations) && order.financial.itemAllocations.length) {
          await db.collection("orders").updateOne(
            { _id: dispute.orderId },
            {
              $set: {
                "financial.itemAllocations.$[allocation].payoutStatus": "held_pending_manual_review",
                "financial.itemAllocations.$[allocation].payoutHoldReason": "dispute_resolved_for_buyer_pending_refund"
              },
              $unset: { "financial.itemAllocations.$[allocation].payoutEligibleAt": "" }
            },
            { session, arrayFilters: allocationFilters }
          );
        }
        if (Array.isArray(order.financial?.allocations?.items) && order.financial.allocations.items.length) {
          await db.collection("orders").updateOne(
            { _id: dispute.orderId },
            {
              $set: {
                "financial.allocations.items.$[allocation].payoutStatus": "held_pending_manual_review",
                "financial.allocations.items.$[allocation].payoutHoldReason": "dispute_resolved_for_buyer_pending_refund"
              },
              $unset: { "financial.allocations.items.$[allocation].payoutEligibleAt": "" }
            },
            { session, arrayFilters: allocationFilters }
          );
        }
      }
      await disputes.updateOne(
        { _id: id, status: { $in: ACTIVE_STATES } },
        {
          $set: { status: decision, reviewedBy: admin._id, reviewedAt: now, resolutionNote: reason, updatedAt: now, ...(decision === "resolved_buyer" && refundRequest ? { refundStatus: "requested", refundReference: refundRequest.reference } : {}) },
          $push: { history: { status: decision, actorId: admin._id, note: reason, createdAt: now } }
        },
        { session }
      );
      if (decision === "resolved_buyer") {
        await db.collection("financial_ledger").updateOne(
          { orderId: dispute.orderId, type: "sale" },
          { $set: { sellerPayoutStatus: "held_pending_manual_review", payoutHoldReason: "dispute_resolved_for_buyer_pending_refund", refundStatus: "requested", refundReference: refundRequest?.reference, updatedAt: now } },
          { session }
        );
      }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "order_dispute_decided",
        targetType: "order_dispute",
        targetId: id,
        orderId: dispute.orderId,
        decision,
        reason,
        createdAt: now,
        financialTransferInitiated: false,
        refundRequestCreated: decision === "resolved_buyer",
        refundReference: refundRequest?.reference ?? null,
        refundAmount: decision === "resolved_buyer" ? Number(order.total) : null
      }, { session });
      outcome.value = "saved";
    });
  } catch (error) {
    console.error("Super Admin dispute decision failed:", error);
    return NextResponse.json({ error: "The dispute decision could not be saved safely." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }
  if (outcome.value === "not_found") return NextResponse.json({ error: "Dispute or order not found." }, { status: 404 });
  if (outcome.value === "refund_unavailable") {
    return NextResponse.json({ error: refundUnavailableMessage }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  if (outcome.value !== "saved") return NextResponse.json({ error: "The dispute changed or already has a decision. Refresh the queue." }, { status: 409 });

  if (decision === "resolved_buyer" && refundRequest && refundOrderId) {
    let refundStatus = "pending_confirmation";
    let providerRefundId: string | null = null;
    let providerMessage = "Refund status could not be confirmed. Seller funds remain held; reconcile Paystack using the recorded refund reference before retrying.";
    try {
      const result = await initiateOrRecoverPaystackRefund(refundRequest);
      refundStatus = result.status;
      providerRefundId = result.providerRefundId;
      providerMessage = result.status === "processed"
        ? "Paystack confirms the refund was processed. It may still take up to 10 business days for the buyer's funds to arrive."
        : result.status === "failed"
          ? "Paystack reports that the refund failed. Seller funds remain held for manual review."
          : result.status === "needs_attention"
            ? "Paystack needs additional information to complete this refund. Seller funds remain held for manual review."
            : "The refund request is recorded with Paystack and is awaiting provider confirmation. Seller funds remain held.";
    } catch (error) {
      console.error("Paystack refund status could not be confirmed:", error instanceof Error ? error.message : "unknown_error");
    }

    const updatedAt = new Date();
    const refundRecordFilter = { provider: "paystack", reference: refundRequest.reference, disputeId: id };
    const savedBeforeUpdate = await db.collection("payment_refunds").findOne(refundRecordFilter);
    const currentRefundStatus = String(savedBeforeUpdate?.status || "requested");
    const refundStatusRank: Record<string, number> = {
      requested: 0, pending_confirmation: 0, pending: 1, processing: 2, needs_attention: 2, failed: 3, processed: 4
    };
    // Webhooks may race the synchronous response; never let an older response
    // downgrade a status already recorded by a signed provider webhook.
    const effectiveRefundStatus = (refundStatusRank[currentRefundStatus] ?? 0) > (refundStatusRank[refundStatus] ?? 0)
      ? currentRefundStatus
      : refundStatus;
    await db.collection("payment_refunds").updateOne(
      { ...refundRecordFilter, status: currentRefundStatus },
      { $set: {
        status: effectiveRefundStatus,
        ...(providerRefundId ? { providerRefundId } : {}),
        lastCheckedAt: updatedAt,
        updatedAt
      } }
    );
    const savedAfterUpdate = await db.collection("payment_refunds").findOne(refundRecordFilter);
    refundStatus = String(savedAfterUpdate?.status || effectiveRefundStatus);
    providerRefundId = savedAfterUpdate?.providerRefundId == null ? providerRefundId : String(savedAfterUpdate.providerRefundId);

    try {
      await Promise.all([
        db.collection("orders").updateOne(
          { _id: refundOrderId, "payment.provider": "paystack", "payment.reference": refundRequest.transactionReference },
          { $set: { "financial.refundStatus": refundStatus, "financial.refundReference": refundRequest.reference, updatedAt } }
        ),
        db.collection("order_disputes").updateOne(
          { _id: id },
          { $set: { refundStatus, refundReference: refundRequest.reference, refundUpdatedAt: updatedAt, updatedAt } }
        ),
        db.collection("financial_ledger").updateOne(
          { orderId: refundOrderId, type: "sale" },
          { $set: { refundStatus, refundReference: refundRequest.reference, sellerPayoutStatus: "held_pending_manual_review", payoutHoldReason: "dispute_resolved_for_buyer_pending_refund", updatedAt } }
        ),
        db.collection("admin_audit_log").insertOne({
          actorId: admin._id,
          actorType: "super_admin",
          action: "order_refund_status_recorded",
          targetType: "order_dispute",
          targetId: id,
          orderId: refundOrderId,
          refundReference: refundRequest.reference,
          refundAmount: refundRequest.amountSubunit / 100,
          refundStatus,
          providerRefundId,
          createdAt: updatedAt
        })
      ]);
    } catch {
      return NextResponse.json({ error: "The refund request was sent or recovered, but some local status updates failed. Seller funds remain held; reconcile with Paystack by refund reference." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({
      ok: true,
      status: decision,
      refundStatus,
      refundReference: refundRequest.reference,
      financialTransferInitiated: false,
      message: providerMessage
    }, { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({
    ok: true,
    status: decision,
    financialTransferInitiated: false,
    message: decision === "resolved_buyer"
      ? "Dispute resolved for the buyer. The refund workflow was not created; contact a Super Admin for reconciliation."
      : decision === "resolved_seller"
        ? "Dispute resolved for the seller. Any settlement still requires normal eligibility and controlled payout checks; no transfer was initiated."
        : "Dispute marked under review. Payout eligibility remains blocked."
  }, { headers: { "Cache-Control": "no-store" } });
}
