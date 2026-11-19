import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { amountToSubunit } from "@/lib/payments";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { verifyPaystackRefundResponse } from "@/lib/paystack-refund-response.mjs";

export const dynamic = "force-dynamic";

function responseRecord(record: Record<string, unknown>) {
  return {
    refundId: String(record._id || ""),
    reference: String(record.reference || ""),
    orderId: String(record.orderId || ""),
    caseId: String(record.caseId || ""),
    amountSubunit: Number(record.amountSubunit || 0),
    currency: String(record.currency || "GHS"),
    status: String(record.status || "reconciliation_required"),
    providerStatus: record.providerStatus || null,
    createdAt: record.createdAt || null,
    updatedAt: record.updatedAt || null
  };
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid refund request." }, { status: 400 });
  }
  const body = parsed.value as Record<string, unknown>;
  const caseId = typeof body.caseId === "string" ? body.caseId.trim() : "";
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const amount = Number(body.amount);
  const amountSubunit = Number.isFinite(amount) ? amountToSubunit(amount) : 0;
  if (!ObjectId.isValid(caseId) || !ObjectId.isValid(orderId) ||
      !/^[A-Za-z0-9_-]{8,64}$/.test(idempotencyKey) ||
      !Number.isSafeInteger(amountSubunit) || amountSubunit <= 0 ||
      Math.abs(amountSubunit / 100 - amount) > 0.000001 ||
      reason.length < 10 || reason.length > 1000) {
    return NextResponse.json({ error: "Provide valid case/order IDs, an idempotency key, a positive amount with at most two decimals, and a reason of 10–1,000 characters." }, { status: 400 });
  }

  const db = await getDatabase();
  const refunds = db.collection("payment_refunds");
  await Promise.all([
    refunds.createIndex({ idempotencyKey: 1 }, { unique: true, name: "uniq_refund_idempotency_key" }),
    refunds.createIndex({ reference: 1 }, { unique: true, name: "uniq_refund_provider_reference" }),
    refunds.createIndex({ orderId: 1, createdAt: -1 }, { name: "refunds_by_order_created" })
  ]);

  const existing = await refunds.findOne({ idempotencyKey });
  if (existing) {
    if (String(existing.caseId) !== caseId || String(existing.orderId) !== orderId ||
        Number(existing.amountSubunit) !== amountSubunit || String(existing.reason) !== reason) {
      return NextResponse.json({ error: "This idempotency key was already used for a different refund request." }, { status: 409 });
    }
    return NextResponse.json({ refund: responseRecord(existing), message: "Existing refund request returned; no duplicate provider request was sent." }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  const client = await getMongoClient();
  const session = client.startSession();
  const caseObjectId = new ObjectId(caseId);
  const orderObjectId = new ObjectId(orderId);
  const now = new Date();
  const refundObjectId = new ObjectId();
  const providerReference = `kmr-${refundObjectId.toHexString()}`;
  let reservationError = "";
  try {
    await session.withTransaction(async () => {
      reservationError = "";
      const dispute = await db.collection("order_disputes").findOne(
        { _id: caseObjectId, orderId: orderObjectId, status: "resolved_buyer" },
        { session, projection: { _id: 1, orderId: 1, status: 1 } }
      );
      if (!dispute) { reservationError = "The dispute must be resolved for the buyer before a refund can be initiated."; return; }

      const order = await db.collection("orders").findOne(
        { _id: orderObjectId, "payment.status": "paid", "payment.provider": "paystack" },
        { session, projection: { _id: 1, status: 1, total: 1, currency: 1, "payment.reference": 1, "payment.transactionId": 1, "payment.status": 1, "payment.provider": 1, "dispute.status": 1, disputeStatus: 1, "refunds.committedSubunit": 1 } }
      );
      if (!order || ["cancelled", "refunded"].includes(String(order.status))) {
        reservationError = "The order is not eligible for a Paystack refund.";
        return;
      }
      const disputeStatus = String(order.dispute?.status || order.disputeStatus || "");
      if (disputeStatus !== "resolved_buyer") {
        reservationError = "The order must have a buyer-favourable dispute outcome before refunding.";
        return;
      }
      const totalSubunit = amountToSubunit(Number(order.total));
      if (!Number.isSafeInteger(totalSubunit) || totalSubunit <= 0 || amountSubunit > totalSubunit) {
        reservationError = "The refund amount exceeds the order's original payment.";
        return;
      }
      const updated = await db.collection("orders").updateOne({
        _id: orderObjectId,
        "payment.status": "paid",
        "payment.provider": "paystack",
        status: { $nin: ["cancelled", "refunded"] },
        $or: [
          { "refunds.committedSubunit": { $exists: false } },
          { "refunds.committedSubunit": { $lte: totalSubunit - amountSubunit } }
        ]
      }, {
        $inc: { "refunds.committedSubunit": amountSubunit },
        $set: { "refunds.updatedAt": now, updatedAt: now }
      }, { session });
      if (updated.modifiedCount !== 1) {
        reservationError = "This refund would exceed the unrefunded order balance. Refresh the case and refund records.";
        return;
      }

      await refunds.insertOne({
        _id: refundObjectId,
        idempotencyKey,
        reference: providerReference,
        orderId: orderObjectId,
        caseId: caseObjectId,
        amountSubunit,
        currency: String(order.currency || "GHS").toUpperCase(),
        reason,
        status: "initiating",
        provider: "paystack",
        providerTransactionReference: String(order.payment.reference || ""),
        createdBy: admin._id,
        createdAt: now,
        updatedAt: now
      }, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "payment_refund_reserved",
        targetType: "payment_refund",
        targetId: refundObjectId,
        orderId: orderObjectId,
        caseId: caseObjectId,
        refundReference: providerReference,
        amountSubunit,
        currency: String(order.currency || "GHS").toUpperCase(),
        reason,
        createdAt: now,
        providerRequestSent: false
      }, { session });
    });
  } catch (error) {
    const duplicate = error && typeof error === "object" && "code" in error && (error as { code?: number }).code === 11000;
    if (duplicate) {
      const raced = await refunds.findOne({ idempotencyKey });
      if (raced) return NextResponse.json({ refund: responseRecord(raced), message: "Existing refund request returned; no duplicate provider request was sent." }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Refund reservation failed:", error);
    return NextResponse.json({ error: "The refund could not be reserved safely. No provider request was sent." }, { status: 503 });
  } finally {
    await session.endSession();
  }
  if (reservationError) return NextResponse.json({ error: reservationError }, { status: 409 });

  const refund = await refunds.findOne({ _id: refundObjectId });
  if (!refund) return NextResponse.json({ error: "Refund reservation could not be confirmed." }, { status: 503 });
  let providerResponse: Response;
  let payload: { status?: boolean; message?: string; data?: { id?: number | string; status?: string; reference?: string; amount?: number | string; currency?: string; transaction?: number | string | { reference?: string } } } | null;
  try {
    providerResponse = await fetch(getPaystackApiUrl("/refund"), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction: String(refund.providerTransactionReference),
        amount: amountSubunit,
        currency: refund.currency,
        reference: providerReference,
        customer_note: reason.slice(0, 200),
        merchant_note: `Kejetia Market approved dispute refund for order ${orderId}; case ${caseId}`.slice(0, 200)
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await providerResponse.json().catch(() => null);
  } catch {
    await refunds.updateOne({ _id: refundObjectId, status: "initiating" }, { $set: { status: "reconciliation_required", updatedAt: new Date(), lastError: "provider_timeout_or_network_error" } });
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "payment_refund_provider_uncertain",
      targetType: "payment_refund", targetId: refundObjectId, orderId: orderObjectId,
      refundReference: providerReference, createdAt: new Date(), providerRequestSent: "unknown"
    });
    return NextResponse.json({ error: "Paystack's response could not be confirmed. The refund is held for reconciliation; do not submit a new request.", refund: responseRecord({ ...refund, status: "reconciliation_required" }) }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  const verifiedProviderRefund = providerResponse.ok
    ? verifyPaystackRefundResponse(payload, {
        reference: providerReference,
        amountSubunit,
        currency: String(refund.currency || "GHS").toUpperCase(),
        transactionReference: String(refund.providerTransactionReference || "")
      })
    : null;

  if (verifiedProviderRefund) {
    // If Paystack confirms the refund is already complete (including its
    // immediate "done" response), apply the terminal state and accounting in
    // one transaction. A failed local transaction leaves the reservation held
    // for reconciliation and never triggers a second provider refund request.
    if (verifiedProviderRefund.status === "processed") {
      const completionSession = client.startSession();
      try {
        await completionSession.withTransaction(async () => {
          const current = await refunds.findOne({ _id: refundObjectId, status: "initiating" }, { session: completionSession });
          if (!current) throw new Error("Refund reservation changed before immediate completion accounting");
          const changed = await refunds.updateOne(
            { _id: refundObjectId, status: "initiating" },
            { $set: {
              status: "processed",
              providerStatus: "processed",
              providerRefundId: verifiedProviderRefund.id,
              providerResponseMessage: verifiedProviderRefund.message,
              providerAcceptedAt: new Date(),
              reconciledAt: new Date(),
              updatedAt: new Date()
            } },
            { session: completionSession }
          );
          if (changed.modifiedCount !== 1) throw new Error("Refund terminal state changed concurrently");
          const order = await db.collection("orders").findOne(
            { _id: orderObjectId },
            { session: completionSession, projection: { total: 1, "refunds.totalRefundedSubunit": 1 } }
          );
          if (!order) throw new Error("Refund order missing during immediate completion accounting");
          const totalRefundedSubunit = Number(order.refunds?.totalRefundedSubunit || 0) + amountSubunit;
          const totalSubunit = amountToSubunit(Number(order.total));
          const orderUpdate = await db.collection("orders").updateOne(
            { _id: orderObjectId, "refunds.committedSubunit": { $gte: amountSubunit } },
            { $set: {
              "refunds.totalRefundedSubunit": totalRefundedSubunit,
              "refunds.updatedAt": new Date(),
              ...(Number.isSafeInteger(totalSubunit) && totalRefundedSubunit >= totalSubunit
                ? { status: "refunded", "payment.status": "refunded" }
                : {}),
              updatedAt: new Date()
            } },
            { session: completionSession }
          );
          if (orderUpdate.modifiedCount !== 1) throw new Error("Refund reservation was missing during completion accounting");
          await db.collection("admin_audit_log").insertOne({
            actorId: admin._id, actorType: "super_admin", action: "payment_refund_reconciled",
            targetType: "payment_refund", targetId: refundObjectId, orderId: orderObjectId,
            refundReference: providerReference, previousStatus: "initiating", status: "processed",
            providerRefundId: verifiedProviderRefund.id, amountSubunit, currency: refund.currency,
            createdAt: new Date(), providerRequestSent: true, immediateProviderCompletion: true
          }, { session: completionSession });
        });
        const completed = await refunds.findOne({ _id: refundObjectId });
        return NextResponse.json({
          refund: responseRecord(completed || { ...refund, status: "processed", providerStatus: "processed" }),
          message: "Paystack confirmed the refund as processed; the refund total was recorded atomically."
        }, { status: 200, headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        console.error("Immediate Paystack refund accounting requires reconciliation:", error);
        await refunds.updateOne(
          { _id: refundObjectId, status: "initiating" },
          { $set: {
            status: "reconciliation_required",
            providerStatus: "processed",
            providerRefundId: verifiedProviderRefund.id,
            providerResponseMessage: verifiedProviderRefund.message,
            lastError: "immediate_processed_accounting_requires_reconciliation",
            updatedAt: new Date()
          } }
        );
        return NextResponse.json({
          error: "Paystack processed the refund, but local accounting needs reconciliation. Do not submit another refund request.",
          refund: responseRecord({ ...refund, status: "reconciliation_required", providerStatus: "processed" })
        }, { status: 202, headers: { "Cache-Control": "no-store" } });
      } finally {
        await completionSession.endSession();
      }
    }
    await refunds.updateOne({ _id: refundObjectId, status: "initiating" }, {
      $set: {
        status: "pending",
        providerStatus: verifiedProviderRefund.status,
        providerRefundId: verifiedProviderRefund.id,
        providerResponseMessage: verifiedProviderRefund.message,
        providerAcceptedAt: new Date(),
        updatedAt: new Date()
      }
    });
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "payment_refund_provider_accepted",
      targetType: "payment_refund", targetId: refundObjectId, orderId: orderObjectId,
      refundReference: providerReference, providerStatus: verifiedProviderRefund.status,
      createdAt: new Date(), providerRequestSent: true
    });
    const saved = await refunds.findOne({ _id: refundObjectId });
    return NextResponse.json({
      refund: responseRecord(saved || { ...refund, status: "pending" }),
      message: "Paystack accepted the refund request. It is not complete until Paystack reports the processed status."
    }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  // A 2xx response can still be ambiguous if the body is malformed, incomplete,
  // or describes a different refund. Never release the reservation in this case:
  // reconcile by the unique refund reference before attempting any further action.
  if (providerResponse.ok) {
    const now = new Date();
    await refunds.updateOne({ _id: refundObjectId, status: "initiating" }, {
      $set: {
        status: "reconciliation_required",
        updatedAt: now,
        providerResponseMessage: String(payload?.message || "Paystack returned an incomplete or unverifiable refund response").slice(0, 300),
        lastError: "provider_response_incomplete_or_unverifiable"
      }
    });
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "payment_refund_provider_uncertain",
      targetType: "payment_refund", targetId: refundObjectId, orderId: orderObjectId,
      refundReference: providerReference, providerHttpStatus: providerResponse.status,
      createdAt: now, providerRequestSent: true
    });
    const latestRefund = await refunds.findOne({ _id: refundObjectId });
    return NextResponse.json({
      error: "Paystack returned an incomplete or unverifiable response. Reconcile this refund before taking further action; do not submit another refund request.",
      refund: responseRecord(latestRefund || { ...refund, status: "reconciliation_required" })
    }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  // A provider 4xx response other than a duplicate reference is treated as a
  // definitive rejection; release the reservation transactionally. A 5xx or
  // duplicate-reference response is ambiguous and must be reconciled, not retried.
  if (providerResponse.status >= 500 || providerResponse.status === 409) {
    await refunds.updateOne({ _id: refundObjectId, status: "initiating" }, {
      $set: { status: "reconciliation_required", updatedAt: new Date(), providerResponseMessage: String(payload?.message || "Provider response requires reconciliation").slice(0, 300) }
    });
    return NextResponse.json({ error: "Paystack returned a response that needs reconciliation. Do not submit a new refund request.", refund: responseRecord({ ...refund, status: "reconciliation_required" }) }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  const failSession = client.startSession();
  try {
    await failSession.withTransaction(async () => {
      const changed = await refunds.updateOne({ _id: refundObjectId, status: "initiating" }, {
        $set: { status: "failed", providerStatus: "request_rejected", providerResponseMessage: String(payload?.message || "Paystack rejected the request").slice(0, 300), updatedAt: new Date() }
      }, { session: failSession });
      if (changed.modifiedCount !== 1) return;
      await db.collection("orders").updateOne({ _id: orderObjectId }, {
        $inc: { "refunds.committedSubunit": -amountSubunit },
        $set: { "refunds.updatedAt": new Date(), updatedAt: new Date() }
      }, { session: failSession });
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "payment_refund_request_rejected",
        targetType: "payment_refund", targetId: refundObjectId, orderId: orderObjectId,
        refundReference: providerReference, providerHttpStatus: providerResponse.status,
        createdAt: new Date(), providerRequestSent: true
      }, { session: failSession });
    });
  } finally {
    await failSession.endSession();
  }
  return NextResponse.json({ error: "Paystack rejected the refund request. The reservation was released.", refund: responseRecord({ ...refund, status: "failed" }) }, { status: 422, headers: { "Cache-Control": "no-store" } });
}
