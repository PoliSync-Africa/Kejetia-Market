import { NextResponse } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { amountToSubunit } from "@/lib/payments";
import { initiateOrRecoverPaystackRefund, type PaystackRefundRequest } from "@/lib/paystack-refunds";

export const dynamic = "force-dynamic";

let indexesPromise: Promise<void> | null = null;
async function ensureRefundIndexes(db: Db) {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection("payment_refunds").createIndex({ provider: 1, reference: 1 }, { unique: true, name: "payment_refunds_provider_reference" }),
      db.collection("payment_refunds").createIndex({ disputeId: 1 }, { unique: true, name: "payment_refunds_dispute_id" })
    ]).then(() => undefined).catch((error) => {
      indexesPromise = null;
      throw error;
    });
  }
  await indexesPromise;
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack refunds are not configured. No refund was submitted." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid case ID and reconciliation reason." }, { status: 400 });
  }
  const body = parsed.value as Record<string, unknown>;
  const caseId = typeof body.caseId === "string" ? body.caseId.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!ObjectId.isValid(caseId)) return NextResponse.json({ error: "Select a valid dispute case." }, { status: 400 });
  if (reason.length < 10 || reason.length > 1000) return NextResponse.json({ error: "Provide an authorization note between 10 and 1,000 characters." }, { status: 400 });

  const db = await getDatabase();
  try {
    await ensureRefundIndexes(db);
  } catch {
    return NextResponse.json({ error: "Refund records are unavailable. No refund was submitted." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const client = await getMongoClient();
  const session = client.startSession();
  const disputeId = new ObjectId(caseId);
  const now = new Date();
  let requestData: PaystackRefundRequest | null = null;
  let orderId: ObjectId | null = null;
  let outcome: "ready" | "not_found" | "not_resolved" | "invalid_payment" | "payout_already_sent" | "refund_not_retryable" | "conflict" = "conflict";
  try {
    await session.withTransaction(async () => {
      requestData = null;
      orderId = null;
      outcome = "conflict";
      const dispute = await db.collection("order_disputes").findOne({ _id: disputeId }, { session });
      if (!dispute) { outcome = "not_found"; return; }
      if (String(dispute.status) !== "resolved_buyer") { outcome = "not_resolved"; return; }
      const order = await db.collection("orders").findOne({ _id: dispute.orderId }, { session });
      if (!order) { outcome = "not_found"; return; }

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
        !/^\d+$/.test(transactionId) ||
        !Number.isSafeInteger(Number(transactionId)) ||
        Number(transactionId) <= 0 ||
        String(order.currency || "").toUpperCase() !== "GHS" ||
        !Number.isSafeInteger(amountSubunit) ||
        amountSubunit <= 0
      ) {
        outcome = "invalid_payment";
        return;
      }

      const payoutAlreadySent = await db.collection("seller_payouts").countDocuments({
        orderId: order._id,
        status: { $in: ["paid", "released", "transferred", "settled"] }
      }, { session });
      if (payoutAlreadySent > 0) { outcome = "payout_already_sent"; return; }

      const reference = `KMREFUND_${order._id.toString()}_${disputeId.toString()}`;
      const refunds = db.collection("payment_refunds");
      const saved = await refunds.findOne({ disputeId }, { session });
      if (saved && !["requested", "pending_confirmation"].includes(String(saved.status))) {
        outcome = "refund_not_retryable";
        return;
      }
      if (saved && (
        saved.reference !== reference ||
        saved.transactionReference !== transactionReference ||
        Number(saved.amountSubunit) !== amountSubunit ||
        String(saved.currency || "").toUpperCase() !== "GHS"
      )) {
        outcome = "conflict";
        return;
      }
      if (!saved) {
        await refunds.insertOne({
          provider: "paystack",
          reference,
          disputeId,
          orderId: order._id,
          transactionReference,
          transactionId,
          amountSubunit,
          amount: Number(order.total),
          currency: "GHS",
          status: "requested",
          initiatedBy: admin._id,
          retryAuthorizedBy: admin._id,
          retryReason: reason,
          requestedAt: now,
          createdAt: now,
          updatedAt: now
        }, { session });
      } else {
        await refunds.updateOne(
          { _id: saved._id, status: { $in: ["requested", "pending_confirmation"] } },
          { $set: { retryAuthorizedBy: admin._id, retryReason: reason, lastRetryAuthorizedAt: now, updatedAt: now } },
          { session }
        );
      }

      requestData = {
        reference,
        transactionReference,
        transactionId,
        amountSubunit,
        currency: "GHS",
        customerNote: "Your refund is being processed following a marketplace dispute decision. The payment provider will confirm its status.",
        merchantNote: `Kejetia dispute ${caseId} retry: ${reason.slice(0, 350)}`
      };
      orderId = order._id;
      await db.collection("orders").updateOne(
        { _id: order._id, "payment.reference": transactionReference },
        { $set: {
          "financial.refundStatus": "requested",
          "financial.refundReference": reference,
          "financial.sellerPayoutStatus": "held_pending_manual_review",
          "financial.payoutHoldReason": "dispute_resolved_for_buyer_pending_refund",
          updatedAt: now
        } },
        { session }
      );
      await db.collection("order_disputes").updateOne(
        { _id: disputeId },
        { $set: { refundStatus: "requested", refundReference: reference, refundUpdatedAt: now, updatedAt: now } },
        { session }
      );
      await db.collection("financial_ledger").updateOne(
        { orderId: order._id, type: "sale" },
        { $set: { refundStatus: "requested", refundReference: reference, sellerPayoutStatus: "held_pending_manual_review", payoutHoldReason: "dispute_resolved_for_buyer_pending_refund", updatedAt: now } },
        { session }
      );
      const reversibleStatuses = ["held", "held_pending_delivery_confirmation", "eligible", "eligible_pending_settlement", "processing"];
      await db.collection("seller_payouts").updateMany(
        { orderId: order._id, status: { $in: reversibleStatuses } },
        { $set: { status: "held_pending_manual_review", blockedReason: "dispute_resolved_for_buyer_pending_refund", updatedAt: now }, $unset: { payoutEligibleAt: "" } },
        { session }
      );
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "buyer_refund_retry_authorized",
        targetType: "order_dispute",
        targetId: disputeId,
        orderId: order._id,
        refundReference: reference,
        refundAmount: Number(order.total),
        reason,
        createdAt: now
      }, { session });
      outcome = "ready";
    });
  } catch (error) {
    console.error("Super Admin refund retry setup failed:", error instanceof Error ? error.message : "unknown_error");
    return NextResponse.json({ error: "Refund reconciliation could not be prepared safely." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }

  if (outcome === "not_found") return NextResponse.json({ error: "Dispute or order not found." }, { status: 404 });
  if (outcome === "not_resolved") return NextResponse.json({ error: "Only a dispute already resolved for the buyer can enter refund reconciliation." }, { status: 409 });
  if (outcome === "invalid_payment") return NextResponse.json({ error: "The original payment is not a verified eligible Paystack GHS payment. Manual reconciliation is required." }, { status: 409 });
  if (outcome === "payout_already_sent") return NextResponse.json({ error: "Seller payouts have already been released. Manual seller recovery and buyer refund reconciliation are required; no automatic refund was submitted." }, { status: 409 });
  if (outcome === "refund_not_retryable") return NextResponse.json({ error: "This refund is already terminal or needs manual provider attention and cannot be automatically retried." }, { status: 409 });
  if (outcome !== "ready" || !requestData || !orderId) return NextResponse.json({ error: "The refund record changed. Refresh the queue before retrying." }, { status: 409 });

  let refundStatus = "pending_confirmation";
  let providerRefundId: string | null = null;
  try {
    const result = await initiateOrRecoverPaystackRefund(requestData, secret);
    refundStatus = result.status;
    providerRefundId = result.providerRefundId;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    if (message === "PAYSTACK_EXISTING_REFUND_NEEDS_REVIEW" || message === "PAYSTACK_REFUND_IDENTITY_MISMATCH") {
      refundStatus = "needs_attention";
    }
    console.error("Paystack refund retry could not be confirmed:", message);
  }

  const updatedAt = new Date();
  const refundFilter = { provider: "paystack", reference: requestData.reference, disputeId };
  const saved = await db.collection("payment_refunds").findOne(refundFilter);
  const currentStatus = String(saved?.status || "requested");
  const rank: Record<string, number> = { requested: 0, pending_confirmation: 0, pending: 1, processing: 2, needs_attention: 2, failed: 3, processed: 4 };
  const effectiveStatus = (rank[currentStatus] ?? 0) > (rank[refundStatus] ?? 0) ? currentStatus : refundStatus;
  await db.collection("payment_refunds").updateOne(
    { ...refundFilter, status: currentStatus },
    { $set: { status: effectiveStatus, ...(providerRefundId ? { providerRefundId } : {}), lastCheckedAt: updatedAt, updatedAt } }
  );
  const persisted = await db.collection("payment_refunds").findOne(refundFilter);
  refundStatus = String(persisted?.status || effectiveStatus);

  try {
    await Promise.all([
      db.collection("orders").updateOne(
        { _id: orderId, "financial.refundReference": requestData.reference },
        { $set: { "financial.refundStatus": refundStatus, updatedAt } }
      ),
      db.collection("order_disputes").updateOne(
        { _id: disputeId, refundReference: requestData.reference },
        { $set: { refundStatus, refundUpdatedAt: updatedAt, updatedAt } }
      ),
      db.collection("financial_ledger").updateOne(
        { orderId, type: "sale" },
        { $set: { refundStatus, updatedAt } }
      )
    ]);
  } catch {
    return NextResponse.json({ error: "Paystack status was checked, but local records could not all be updated. Reconcile by refund reference." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const message = refundStatus === "processed"
    ? "Paystack confirms the refund was processed. The buyer's bank may take up to 10 business days to post the funds."
    : refundStatus === "failed" || refundStatus === "needs_attention"
      ? "The refund needs manual provider reconciliation. Seller payouts remain held."
      : "Refund status is recorded and awaiting final Paystack confirmation. Seller payouts remain held.";
  return NextResponse.json({ ok: true, refundStatus, refundReference: requestData.reference, message }, { headers: { "Cache-Control": "no-store" } });
}
