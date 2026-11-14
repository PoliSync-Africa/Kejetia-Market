import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { amountToSubunit } from "@/lib/payments";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

type PaystackPayload = {
  status?: boolean;
  message?: string;
  data?: {
    id?: number | string;
    reference?: string;
    status?: string;
    amount?: number | string;
    currency?: string;
  };
};

async function paystackRequest(path: string, init: RequestInit): Promise<{ response: Response; payload: PaystackPayload | null }> {
  const response = await fetch(getPaystackApiUrl(path), {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return { response, payload: await response.json().catch(() => null) as PaystackPayload | null };
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Paystack refunds are not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid dispute case ID." }, { status: 400 });
  }
  const caseId = typeof (parsed.value as Record<string, unknown>).caseId === "string"
    ? String((parsed.value as Record<string, unknown>).caseId) : "";
  if (!ObjectId.isValid(caseId)) return NextResponse.json({ error: "Select a valid dispute case." }, { status: 400 });

  const db = await getDatabase();
  const dispute = await db.collection("order_disputes").findOne({ _id: new ObjectId(caseId), status: "resolved_buyer" });
  if (!dispute || !(dispute.orderId instanceof ObjectId)) {
    return NextResponse.json({ error: "A buyer-resolved dispute with a valid order is required before refunding." }, { status: 409 });
  }

  const order = await db.collection("orders").findOne({ _id: dispute.orderId });
  if (!order) return NextResponse.json({ error: "The order for this dispute was not found." }, { status: 404 });
  if (order.refund && typeof order.refund === "object") {
    return NextResponse.json({
      error: "A refund attempt already exists. Check its status or reconcile it with Paystack before taking further action.",
      refundStatus: order.refund.status || "unknown",
    }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  if (["cancelled", "refunded"].includes(String(order.status || ""))) {
    return NextResponse.json({ error: "Cancelled or already-refunded orders cannot start another refund." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  const reference = typeof order.payment?.reference === "string" ? order.payment.reference.trim() : "";
  const total = Number(order.total);
  if (order.payment?.provider !== "paystack" || order.payment?.status !== "paid" || !reference || !Number.isFinite(total) || total <= 0 || String(order.currency || "GHS").toUpperCase() !== "GHS") {
    return NextResponse.json({ error: "Only verified, paid GHS Paystack orders with a saved transaction reference can be refunded automatically." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  const amount = amountToSubunit(total);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return NextResponse.json({ error: "The order total cannot be converted to a safe refund amount." }, { status: 409 });
  }

  const claimAt = new Date();
  const claim = await db.collection("orders").updateOne(
    {
      _id: order._id,
      "payment.provider": "paystack",
      "payment.status": "paid",
      "payment.reference": reference,
      "dispute.status": "resolved_buyer",
      refund: { $exists: false },
    },
    {
      $set: {
        refund: {
          status: "initiating",
          provider: "paystack",
          reference,
          amount: total,
          currency: "GHS",
          requestedBy: admin._id,
          requestedAt: claimAt,
        },
        "financial.sellerPayoutStatus": "held_pending_manual_review",
        "financial.payoutHoldReason": "buyer_dispute_refund_in_progress",
        updatedAt: claimAt,
      },
    },
  );
  if (claim.modifiedCount !== 1) {
    return NextResponse.json({ error: "A refund attempt already exists or the order changed. Refresh and reconcile before retrying." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const verification = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" });
    const verified = verification.payload?.data;
    if (!verification.response.ok || verification.payload?.status !== true ||
      String(verified?.reference || "") !== reference ||
      String(verified?.status || "").toLowerCase() !== "success" ||
      Number(verified?.amount) !== amount ||
      String(verified?.currency || "").toUpperCase() !== "GHS") {
      await db.collection("orders").updateOne(
        { _id: order._id, "refund.status": "initiating" },
        { $set: { "refund.status": "pending_reconciliation", "refund.lastError": "provider_verification_mismatch", "refund.updatedAt": new Date(), updatedAt: new Date() } },
      );
      return NextResponse.json({ error: "Paystack could not verify the exact paid transaction and amount. The refund is held for reconciliation; no refund request was sent." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }

    const refundResult = await paystackRequest("/refund", {
      method: "POST",
      body: JSON.stringify({ transaction: reference, amount, currency: "GHS", customer_note: "Refund approved following a Kejetia Market buyer dispute." }),
    });
    const refundData = refundResult.payload?.data;
    if (!refundResult.response.ok || refundResult.payload?.status !== true || !refundData) {
      await db.collection("orders").updateOne(
        { _id: order._id, "refund.status": "initiating" },
        { $set: { "refund.status": "pending_reconciliation", "refund.lastError": "provider_result_uncertain", "refund.updatedAt": new Date(), updatedAt: new Date() } },
      );
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "dispute_refund_needs_reconciliation",
        targetType: "order", targetId: order._id, caseId: dispute._id, provider: "paystack",
        reference, amount: total, currency: "GHS", createdAt: new Date(),
      });
      return NextResponse.json({ error: "Paystack did not confirm the refund request. Its status requires reconciliation; do not retry automatically." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const providerStatus = String(refundData.status || "pending").toLowerCase();
    const refundStatus = providerStatus === "processed" ? "processed" : providerStatus === "failed" ? "failed" : "processing";
    const finishedAt = new Date();
    const orderUpdate: Record<string, unknown> = {
      "refund.status": refundStatus,
      "refund.providerRefundId": refundData.id == null ? null : String(refundData.id),
      "refund.providerStatus": providerStatus,
      "refund.updatedAt": finishedAt,
      updatedAt: finishedAt,
    };
    if (refundStatus === "processed") {
      orderUpdate.status = "refunded";
      orderUpdate["payment.status"] = "refunded";
      orderUpdate["financial.refundedAt"] = finishedAt;
      orderUpdate["financial.refundAmount"] = total;
      orderUpdate["financial.sellerPayoutStatus"] = "cancelled";
      orderUpdate["financial.payoutHoldReason"] = "buyer_dispute_refund_processed";
    }
    await db.collection("orders").updateOne({ _id: order._id, "refund.status": "initiating" }, { $set: orderUpdate });
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin",
      action: refundStatus === "processed" ? "dispute_refund_processed" : "dispute_refund_initiated",
      targetType: "order", targetId: order._id, caseId: dispute._id,
      provider: "paystack", providerRefundId: refundData.id == null ? null : String(refundData.id),
      providerStatus, reference, amount: total, currency: "GHS",
      createdAt: finishedAt,
    });

    return NextResponse.json({
      ok: true,
      refundStatus,
      providerStatus,
      message: refundStatus === "processed"
        ? "Paystack confirms the refund was processed."
        : "Paystack accepted the refund request. The refund is not yet confirmed as processed; reconcile its provider status before releasing any seller funds.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await db.collection("orders").updateOne(
      { _id: order._id, "refund.status": "initiating" },
      { $set: { "refund.status": "pending_reconciliation", "refund.lastError": "provider_timeout_or_network_error", "refund.updatedAt": new Date(), updatedAt: new Date() } },
    ).catch(() => undefined);
    return NextResponse.json({ error: "The refund request outcome is uncertain. The order remains payout-held; reconcile the Paystack transaction before retrying." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
