import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { amountToSubunit } from "@/lib/payments";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";

export const dynamic = "force-dynamic";

type RefundStatus = "initiating" | "pending" | "processing" | "needs-attention" | "processed" | "failed" | "reconciliation_required";

function safeStatus(value: unknown): RefundStatus {
  const status = String(value || "").toLowerCase();
  if (["pending", "processing", "needs-attention", "processed", "failed"].includes(status)) return status as RefundStatus;
  return "reconciliation_required";
}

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

  if (providerResponse.ok && payload?.status && payload.data) {
    const providerStatus = safeStatus(payload.data.status);
    await refunds.updateOne({ _id: refundObjectId, status: "initiating" }, {
      $set: {
        // Never commit a provider terminal status before the accounting transaction runs.
        // The signed webhook or explicit reconciliation applies processed/failed atomically.
        status: "pending",
        providerStatus: payload.data.status || "pending",
        providerRefundId: payload.data.id == null ? null : String(payload.data.id),
        providerResponseMessage: String(payload.message || "Refund queued by Paystack").slice(0, 300),
        providerAcceptedAt: new Date(),
        updatedAt: new Date()
      }
    });
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "payment_refund_provider_accepted",
      targetType: "payment_refund", targetId: refundObjectId, orderId: orderObjectId,
      refundReference: providerReference, providerStatus: payload.data.status || "pending",
      createdAt: new Date(), providerRequestSent: true
    });
    const saved = await refunds.findOne({ _id: refundObjectId });
    return NextResponse.json({
      refund: responseRecord(saved || { ...refund, status: "pending" }),
      message: "Paystack accepted the refund request. It is not complete until Paystack reports the processed status."
    }, { status: 202, headers: { "Cache-Control": "no-store" } });
  }

  // A 2xx response is not proof of a valid refund decision when its body is
  // empty, malformed, or lacks the fields needed to identify and verify this
  // refund. Keep the reservation held for reconciliation rather than treating
  // an uncertain provider outcome as a rejection and risking a duplicate refund.
  if (providerResponse.ok && (
    !payload?.status ||
    !payload.data ||
    typeof payload.data.status !== "string" ||
    !payload.data.status.trim() ||
    String(payload.data.reference || "") !== providerReference ||
    !Number.isSafeInteger(Number(payload.data.amount)) ||
    Number(payload.data.amount) !== amountSubunit ||
    String(payload.data.currency || "").toUpperCase() !== String(refund.currency || "GHS").toUpperCase()
  )) {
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
    const held = await refunds.findOne({ _id: refundObjectId });
    return NextResponse.json({
      error: "Paystack returned an incomplete or unverifiable response. The reservation remains held for reconciliation; do not submit a new refund request.",
      refund: responseRecord(held || { ...refund, status: "reconciliation_required" })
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
