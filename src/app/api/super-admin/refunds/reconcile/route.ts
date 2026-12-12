import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { amountToSubunit } from "@/lib/payments";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";

export const dynamic = "force-dynamic";

const RECONCILABLE_STATUSES = ["initiating", "pending", "processing", "needs-attention", "reconciliation_required"] as const;
type ProviderRefundStatus = "pending" | "processing" | "needs-attention" | "processed" | "failed";

function parseProviderStatus(value: unknown): ProviderRefundStatus | null {
  const status = String(value || "").trim().toLowerCase();
  // Some immediate Paystack responses use "done" for a completed refund.
  // Normalize it to the canonical terminal status used by accounting.
  const normalized = status === "done" ? "processed" : status;
  return ["pending", "processing", "needs-attention", "processed", "failed"].includes(normalized)
    ? normalized as ProviderRefundStatus
    : null;
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid refund reconciliation request." }, { status: 400 });
  }
  const body = parsed.value as Record<string, unknown>;
  const refundId = typeof body.refundId === "string" ? body.refundId.trim() : "";
  if (!ObjectId.isValid(refundId)) return NextResponse.json({ error: "A valid refund ID is required." }, { status: 400 });

  const db = await getDatabase();
  const refunds = db.collection("payment_refunds");
  const refundObjectId = new ObjectId(refundId);
  const localRefund = await refunds.findOne({ _id: refundObjectId, provider: "paystack" });
  if (!localRefund) return NextResponse.json({ error: "The local Paystack refund record was not found." }, { status: 404 });

  const currentStatus = String(localRefund.status || "");
  if (currentStatus === "processed" || currentStatus === "failed") {
    return NextResponse.json({
      refund: { id: refundId, reference: String(localRefund.reference || ""), status: currentStatus, providerStatus: localRefund.providerStatus || currentStatus },
      message: "This refund is already in a terminal state locally; no changes were made."
    }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
  if (!RECONCILABLE_STATUSES.includes(currentStatus as typeof RECONCILABLE_STATUSES[number])) {
    return NextResponse.json({ error: "This refund is not in a reconcilable state." }, { status: 409 });
  }

  const reference = String(localRefund.reference || "").trim();
  const expectedAmount = Number(localRefund.amountSubunit);
  const expectedCurrency = String(localRefund.currency || "GHS").toUpperCase();
  if (!reference || !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0) {
    return NextResponse.json({ error: "The local refund record is missing valid provider reference or amount data." }, { status: 409 });
  }

  let providerResponse: Response;
  let providerPayload: { status?: boolean; message?: string; data?: Array<{ id?: number | string; reference?: string; status?: string; amount?: number | string; currency?: string }> } | null;
  try {
    const url = getPaystackApiUrl(`/refund?reference=${encodeURIComponent(reference)}`);
    providerResponse = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${secret}`, "Cache-Control": "no-cache" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    providerPayload = await providerResponse.json().catch(() => null);
  } catch {
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "payment_refund_reconciliation_unavailable",
      targetType: "payment_refund", targetId: refundObjectId, refundReference: reference,
      createdAt: new Date(), providerRequestSent: false
    });
    return NextResponse.json({ error: "Paystack could not be reached. The refund remains unchanged; retry reconciliation later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  if (!providerResponse.ok || !providerPayload?.status || !Array.isArray(providerPayload.data)) {
    return NextResponse.json({ error: "Paystack did not return a verifiable refund record. The local status and reservation remain unchanged." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const matches = providerPayload.data.filter((item) => String(item.reference || "") === reference);
  if (matches.length !== 1) {
    return NextResponse.json({ error: matches.length ? "Paystack returned duplicate matching refund records; manual review is required." : "Paystack has not returned this refund reference yet. The local status remains unchanged." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const providerRefund = matches[0];
  const providerAmount = Number(providerRefund.amount);
  const providerCurrency = String(providerRefund.currency || "").toUpperCase();
  const providerStatus = parseProviderStatus(providerRefund.status);
  if (!Number.isSafeInteger(providerAmount) || providerAmount !== expectedAmount || providerCurrency !== expectedCurrency || !providerStatus) {
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "payment_refund_reconciliation_mismatch",
      targetType: "payment_refund", targetId: refundObjectId, refundReference: reference,
      expectedAmountSubunit: expectedAmount, providerAmountSubunit: providerAmount,
      expectedCurrency, providerCurrency, providerStatus: String(providerRefund.status || ""),
      createdAt: new Date(), providerRequestSent: false
    });
    return NextResponse.json({ error: "Paystack refund details do not match the local record or contain an unknown status. No financial state was changed." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  const client = await getMongoClient();
  const session = client.startSession();
  let resultStatus = "";
  let changed = false;
  try {
    await session.withTransaction(async () => {
      const current = await refunds.findOne({ _id: refundObjectId, provider: "paystack" }, { session });
      if (!current) throw new Error("Local refund record disappeared during reconciliation");
      const previousStatus = String(current.status || "");
      if (previousStatus === "processed" || previousStatus === "failed") {
        resultStatus = previousStatus;
        changed = false;
        return;
      }
      if (!RECONCILABLE_STATUSES.includes(previousStatus as typeof RECONCILABLE_STATUSES[number])) {
        throw new Error("Refund status changed to a non-reconcilable state");
      }
      if (String(current.reference || "") !== reference || Number(current.amountSubunit) !== expectedAmount ||
          String(current.currency || "GHS").toUpperCase() !== expectedCurrency) {
        throw new Error("Local refund record changed during reconciliation");
      }

      const now = new Date();
      const update = await refunds.updateOne(
        { _id: refundObjectId, status: previousStatus },
        { $set: { status: providerStatus, providerStatus, providerRefundId: providerRefund.id == null ? current.providerRefundId || null : String(providerRefund.id), reconciledAt: now, reconciledBy: admin._id, updatedAt: now } },
        { session }
      );
      if (update.modifiedCount !== 1) throw new Error("Refund status changed concurrently");
      const orderId = current.orderId instanceof ObjectId ? current.orderId : ObjectId.isValid(String(current.orderId)) ? new ObjectId(String(current.orderId)) : null;
      if (!orderId) throw new Error("Refund record has invalid orderId");

      if (providerStatus === "failed") {
        const release = await db.collection("orders").updateOne(
          { _id: orderId, "refunds.committedSubunit": { $gte: expectedAmount } },
          { $inc: { "refunds.committedSubunit": -expectedAmount }, $set: { "refunds.updatedAt": now, updatedAt: now } },
          { session }
        );
        if (release.modifiedCount !== 1) throw new Error("Could not safely release the refund reservation");
      } else if (providerStatus === "processed") {
        const order = await db.collection("orders").findOne({ _id: orderId }, { session, projection: { total: 1, "refunds.totalRefundedSubunit": 1 } });
        if (!order) throw new Error("Refund order missing");
        const totalRefundedSubunit = Number(order.refunds?.totalRefundedSubunit || 0) + expectedAmount;
        const totalSubunit = amountToSubunit(Number(order.total));
        await db.collection("orders").updateOne(
          { _id: orderId },
          { $set: {
            "refunds.totalRefundedSubunit": totalRefundedSubunit,
            "refunds.updatedAt": now,
            ...(Number.isSafeInteger(totalSubunit) && totalRefundedSubunit >= totalSubunit ? { status: "refunded", "payment.status": "refunded" } : {}),
            updatedAt: now
          } },
          { session }
        );
      }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "payment_refund_reconciled",
        targetType: "payment_refund", targetId: refundObjectId, orderId,
        refundReference: reference, previousStatus, status: providerStatus,
        providerRefundId: providerRefund.id == null ? null : String(providerRefund.id),
        amountSubunit: expectedAmount, currency: expectedCurrency, createdAt: now,
        providerRequestSent: false
      }, { session });
      resultStatus = providerStatus;
      changed = true;
    });
  } catch (error) {
    console.error("Paystack refund reconciliation could not be applied:", error);
    return NextResponse.json({ error: "The provider status was retrieved, but local reconciliation could not be completed safely. Refresh the record and retry." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }

  return NextResponse.json({
    refund: { id: refundId, reference, status: resultStatus, providerStatus },
    message: changed ? `Refund reconciled to Paystack status: ${providerStatus}.` : `Refund is already ${resultStatus}; no duplicate financial update was applied.`
  }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
