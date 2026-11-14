import { NextResponse } from "next/server";
import { ObjectId, type Document } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import {
  buildPaystackRefundReference,
  submitPaystackRefund,
  toPaystackMinorUnits,
} from "@/lib/paystack-refunds.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const REUSABLE_PROVIDER_STATES = ["pending", "processing", "processed", "needs_attention"];
const RESERVATION_EXCLUDED_STATES = ["failed", "reversed"];

type PreflightResult =
  | { kind: "ready"; record: Document; orderTotalMinor: number; orderId: ObjectId }
  | { kind: "existing"; record: Document }
  | { kind: "error"; status: number; message: string };

function statusMessage(status: string, amountGhs: number) {
  switch (status) {
    case "processed":
      return `Paystack reports the GHS ${amountGhs.toFixed(2)} refund as processed. The customer's bank or payment provider may take additional time to credit it.`;
    case "pending":
    case "processing":
      return `Paystack accepted the GHS ${amountGhs.toFixed(2)} refund request. The refund is not yet confirmed as processed.`;
    case "needs_attention":
      return "Paystack needs additional action before this refund can continue. Review the refund in Paystack; do not collect bank details through chat or email.";
    case "failed":
      return "Paystack reports that the refund failed. The case remains on record for manual financial review.";
    case "reversed":
      return "Paystack reports a reversal for this refund. Review the provider record before taking further action.";
    default:
      return "Paystack's response could not be confirmed. Retry only from this case so the same refund reference is reused.";
  }
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json({ error: "Recent Super Admin verification is required." }, { status: 401, headers: NO_STORE });
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) return NextResponse.json({ error: "Paystack refunds are not configured." }, { status: 503, headers: NO_STORE });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid refund request." }, { status: 400, headers: NO_STORE });
  }

  const body = parsed.value as Record<string, unknown>;
  const caseId = typeof body.caseId === "string" ? body.caseId.trim() : "";
  const rawAmount = body.amountGhs;
  const amountGhs = typeof rawAmount === "number"
    ? rawAmount
    : typeof rawAmount === "string" && rawAmount.trim() ? Number(rawAmount) : Number.NaN;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!ObjectId.isValid(caseId)) return NextResponse.json({ error: "Select a valid dispute case." }, { status: 400, headers: NO_STORE });
  if (reason.length < 10 || reason.length > 1000) {
    return NextResponse.json({ error: "Provide a refund reason between 10 and 1,000 characters." }, { status: 400, headers: NO_STORE });
  }

  let amountMinor: number;
  try {
    amountMinor = toPaystackMinorUnits(amountGhs);
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Enter a valid refund amount in Ghanaian cedis."
    }, { status: 400, headers: NO_STORE });
  }

  const caseObjectId = new ObjectId(caseId);
  const providerReference = buildPaystackRefundReference(caseId);
  const db = await getDatabase();
  const client = await getMongoClient();
  const refundCollection = db.collection("payment_refunds");

  try {
    await Promise.all([
      refundCollection.createIndex({ caseId: 1 }, { unique: true, name: "uniq_payment_refund_case" }),
      refundCollection.createIndex({ providerReference: 1 }, { unique: true, name: "uniq_paystack_refund_reference" }),
      refundCollection.createIndex({ orderId: 1, status: 1 }, { name: "idx_payment_refunds_order_status" }),
    ]);
  } catch {
    return NextResponse.json({ error: "Refund tracking could not be prepared safely." }, { status: 503, headers: NO_STORE });
  }

  const preflightState: { value: PreflightResult } = { value: { kind: "error", status: 503, message: "The refund could not be reserved safely." } };
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      preflightState.value = { kind: "error", status: 503, message: "The refund could not be reserved safely." };
      const dispute = await db.collection("order_disputes").findOne(
        { _id: caseObjectId, status: "resolved_buyer" },
        { session, projection: { _id: 1, orderId: 1, buyerId: 1, status: 1, resolutionNote: 1 } }
      );
      if (!dispute || !(dispute.orderId instanceof ObjectId)) {
        preflightState.value = { kind: "error", status: 409, message: "Only a saved buyer-favourable dispute decision can authorize a refund." };
        return;
      }

      const order = await db.collection("orders").findOne(
        { _id: dispute.orderId },
        { session, projection: { total: 1, currency: 1, status: 1, payment: 1, buyerId: 1 } }
      );
      if (!order) {
        preflightState.value = { kind: "error", status: 404, message: "The order for this dispute could not be found." };
        return;
      }

      let orderTotalMinor: number;
      try {
        orderTotalMinor = toPaystackMinorUnits(Number(order.total));
      } catch {
        preflightState.value = { kind: "error", status: 409, message: "The order total is invalid; finance review is required before refunding." };
        return;
      }
      const existing = await refundCollection.findOne({ caseId: caseObjectId }, { session }) as Document | null;
      if (existing) {
        if (Number(existing.amountMinor) !== amountMinor) {
          preflightState.value = { kind: "error", status: 409, message: "This dispute already has a refund reservation for a different amount. Do not create a second refund." };
          return;
        }
        if (REUSABLE_PROVIDER_STATES.includes(String(existing.status))) {
          preflightState.value = { kind: "existing", record: existing };
          return;
        }
        if (["failed", "reversed"].includes(String(existing.status))) {
          preflightState.value = { kind: "error", status: 409, message: "A previous provider refund is terminal. Review the Paystack record before authorizing another payment action." };
          return;
        }
        if (
          existing.providerReference !== providerReference ||
          existing.paymentReference !== order.payment?.reference ||
          existing.orderId?.toString() !== dispute.orderId.toString()
        ) {
          preflightState.value = { kind: "error", status: 409, message: "The saved refund reservation does not match the current order and provider reference." };
          return;
        }
        preflightState.value = { kind: "ready", record: existing, orderTotalMinor, orderId: dispute.orderId };
        return;
      }

      if (order.payment?.status !== "paid" || order.status === "cancelled" || order.status === "refunded") {
        preflightState.value = { kind: "error", status: 409, message: "Only a paid, not-yet-refunded order can start a new Paystack refund." };
        return;
      }
      if (order.payment?.provider !== "paystack" || typeof order.payment?.reference !== "string" || !order.payment.reference.trim()) {
        preflightState.value = { kind: "error", status: 409, message: "This order has no supported Paystack transaction reference. Finance must review it manually." };
        return;
      }
      if (String(order.currency || "").toUpperCase() !== "GHS") {
        preflightState.value = { kind: "error", status: 409, message: "Automatic dispute refunds currently support only GHS orders." };
        return;
      }
      if (amountMinor > orderTotalMinor) {
        preflightState.value = { kind: "error", status: 400, message: "The refund amount cannot exceed the original order total." };
        return;
      }

      // Touch the order inside this transaction so simultaneous refund
      // reservations for different cases on the same order conflict and retry
      // against the latest reserved-refund total instead of overspending it.
      const reservationGuard = await db.collection("orders").updateOne(
        { _id: dispute.orderId, "payment.status": "paid", status: { $nin: ["cancelled", "refunded"] } },
        { $inc: { "financial.refundReservationVersion": 1 } },
        { session }
      );
      if (reservationGuard.modifiedCount !== 1) {
        preflightState.value = { kind: "error", status: 409, message: "The order changed while its refundable balance was being checked." };
        return;
      }

      const priorRefunds = await refundCollection.find(
        { orderId: dispute.orderId, status: { $nin: RESERVATION_EXCLUDED_STATES } },
        { session, projection: { amountMinor: 1 } }
      ).toArray();
      const reservedMinor = priorRefunds.reduce((sum, item) => {
        const value = Number(item.amountMinor);
        return Number.isSafeInteger(value) && value > 0 ? sum + value : Number.MAX_SAFE_INTEGER;
      }, 0);
      if (!Number.isSafeInteger(reservedMinor) || reservedMinor + amountMinor > orderTotalMinor) {
        preflightState.value = { kind: "error", status: 409, message: "This order already has pending or completed refunds that leave insufficient refundable balance." };
        return;
      }

      const now = new Date();
      const record: Document = {
        _id: new ObjectId(),
        caseId: caseObjectId,
        orderId: dispute.orderId,
        buyerId: dispute.buyerId,
        paymentReference: order.payment.reference,
        providerReference,
        amountMinor,
        amountGhs: amountMinor / 100,
        currency: "GHS",
        reason,
        initiatedBy: admin._id,
        status: "initiating",
        createdAt: now,
        updatedAt: now,
      };
      await refundCollection.insertOne(record, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "buyer_dispute_refund_authorized",
        targetType: "order_dispute",
        targetId: caseObjectId,
        orderId: dispute.orderId,
        amountMinor,
        currency: "GHS",
        providerReference,
        reason,
        createdAt: now,
      }, { session });
      preflightState.value = { kind: "ready", record, orderTotalMinor, orderId: dispute.orderId };
    });
  } catch {
    return NextResponse.json({ error: "The refund reservation could not be saved safely." }, { status: 503, headers: NO_STORE });
  } finally {
    await session.endSession();
  }

  // Assignments inside withTransaction's callback are not visible to TypeScript's
  // control-flow analysis. Read the mutable result after the transaction finishes.
  const preflight = preflightState.value;
  if (preflight.kind === "error") {
    return NextResponse.json({ error: preflight.message }, { status: preflight.status, headers: NO_STORE });
  }
  if (preflight.kind === "existing") {
    const status = String(preflight.record.status);
    return NextResponse.json({
      ok: true,
      idempotent: true,
      status,
      amountGhs: Number(preflight.record.amountGhs),
      message: statusMessage(status, Number(preflight.record.amountGhs)),
    }, { headers: NO_STORE });
  }

  const record = preflight.record;
  const recordAmountMinor = Number(record.amountMinor);
  const recordAmountGhs = recordAmountMinor / 100;
  const reference = String(record.providerReference);
  const transactionReference = String(record.paymentReference);
  const currency = String(record.currency || "GHS");
  const result = await submitPaystackRefund({
    secretKey,
    transactionReference,
    amountMinor: recordAmountMinor,
    currency,
    refundReference: reference,
    customerNote: "Approved buyer dispute refund",
    merchantNote: `Case ${caseId}; GHS ${recordAmountGhs.toFixed(2)}; ${String(record.reason || reason).slice(0, 180)}`,
  });

  const now = new Date();
  const status = result.outcome === "rejected"
    ? "failed"
    : result.outcome === "unknown"
      ? "provider_outcome_unknown"
      : result.status;
  await refundCollection.updateOne(
    { caseId: caseObjectId, providerReference: reference },
    { $set: {
      status,
      providerStatus: result.providerStatus,
      providerRefundId: result.providerRefundId,
      expectedAt: result.expectedAt ? new Date(result.expectedAt) : null,
      providerMessage: result.message.slice(0, 240),
      updatedAt: now,
      ...(status === "processed" ? { processedAt: now } : {}),
    } }
  );
  await db.collection("order_disputes").updateOne(
    { _id: caseObjectId, status: "resolved_buyer" },
    { $set: {
      refundStatus: status,
      refundAmountMinor: recordAmountMinor,
      refundAmountGhs: recordAmountGhs,
      refundReference: reference,
      refundUpdatedAt: now,
    } }
  );

  const processedRefunds = await refundCollection.find(
    { orderId: preflight.orderId, status: "processed" },
    { projection: { amountMinor: 1 } }
  ).toArray();
  const refundedMinor = processedRefunds.reduce((sum, item) => {
    const value = Number(item.amountMinor);
    return Number.isSafeInteger(value) && value > 0 ? sum + value : sum;
  }, 0);
  const orderUpdate: Record<string, unknown> = {
    "financial.refundStatus": status,
    "financial.refundReference": reference,
    "financial.refundAmountGhs": recordAmountGhs,
    "financial.refundedAmountGhs": refundedMinor / 100,
    "financial.refundUpdatedAt": now,
    updatedAt: now,
  };
  if (refundedMinor >= preflight.orderTotalMinor) {
    orderUpdate.status = "refunded";
    orderUpdate["payment.status"] = "refunded";
  }
  await db.collection("orders").updateOne({ _id: preflight.orderId }, { $set: orderUpdate });
  await db.collection("admin_audit_log").insertOne({
    actorId: admin._id,
    actorType: "super_admin",
    action: "buyer_dispute_refund_provider_result",
    targetType: "order_dispute",
    targetId: caseObjectId,
    orderId: preflight.orderId,
    amountMinor: recordAmountMinor,
    currency: "GHS",
    providerReference: reference,
    providerStatus: result.providerStatus,
    refundStatus: status,
    reason,
    createdAt: now,
  });

  const bodyOut = {
    ok: result.outcome !== "rejected",
    status,
    amountGhs: recordAmountGhs,
    reference,
    message: statusMessage(status, recordAmountGhs),
  };
  if (result.outcome === "rejected") return NextResponse.json(bodyOut, { status: 502, headers: NO_STORE });
  if (result.outcome === "unknown") return NextResponse.json(bodyOut, { status: 202, headers: NO_STORE });
  return NextResponse.json(bodyOut, { headers: NO_STORE });
}
