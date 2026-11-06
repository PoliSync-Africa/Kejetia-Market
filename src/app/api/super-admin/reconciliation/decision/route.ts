import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

const ACTIVE_DISPUTES = ["open", "pending", "under_review", "escalated"];
const REVIEWABLE_STATUSES = ["pending_manual_review", "under_review"];

type ReconciliationRequest = {
  requestId?: string;
  itemId?: string;
  sellerId?: string;
  status?: string;
};

export async function POST(request: Request) {
  const user = await getCurrentSuperAdmin();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (false) {
    return NextResponse.json({ error: "Super-admin access required." }, { status: 403 });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
  const requestId = typeof body?.requestId === "string" ? body.requestId.trim() : "";
  const decision = body?.decision;
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!ObjectId.isValid(orderId) || !requestId || requestId.length > 100) {
    return NextResponse.json({ error: "A valid orderId and reconciliation requestId are required." }, { status: 400 });
  }
  if (decision !== "approve_manual_review" && decision !== "reject") {
    return NextResponse.json({ error: "Decision must be approve_manual_review or reject." }, { status: 400 });
  }
  if (reason.length < 10 || reason.length > 1000) {
    return NextResponse.json({ error: "Provide a decision reason between 10 and 1000 characters." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const orders = db.collection("orders");
  const orderObjectId = new ObjectId(orderId);
  const reviewedAt = new Date();
  const nextStatus = decision === "approve_manual_review" ? "approved_pending_action" : "rejected";
  const actorId = user._id.toString();

  const session = client.startSession();
  try {
    let outcome: "saved" | "not_found" | "conflict" = "conflict";
    let transactionCommitted = false;
    let sellerIdToNotify: string | null = null;
    let itemIdToNotify: string | null = null;

    await session.withTransaction(async () => {
      const order = await orders.findOne(
        { _id: orderObjectId },
        { session, projection: { status: 1, payment: 1, dispute: 1, disputeStatus: 1, reconciliationRequests: 1 } }
      );
      if (!order) {
        outcome = "not_found";
        return;
      }
      if (order.payment?.status !== "paid" || ["cancelled", "refunded"].includes(String(order.status))) {
        outcome = "conflict";
        return;
      }
      const disputeStatus = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
      if (ACTIVE_DISPUTES.includes(disputeStatus)) {
        outcome = "conflict";
        return;
      }

      const requests = Array.isArray(order.reconciliationRequests)
        ? order.reconciliationRequests as ReconciliationRequest[]
        : [];
      const matchingRequests = requests.filter((entry) => entry.requestId === requestId);
      if (matchingRequests.length !== 1) {
        outcome = "conflict";
        return;
      }
      const target = matchingRequests[0];
      if (!target || !REVIEWABLE_STATUSES.includes(String(target.status))) {
        outcome = "conflict";
        return;
      }

      const update = await orders.updateOne(
        {
          _id: orderObjectId,
          "payment.status": "paid",
          status: { $nin: ["cancelled", "refunded"] },
          "reconciliationRequests": {
            $elemMatch: { requestId, status: { $in: REVIEWABLE_STATUSES } }
          },
          $nor: [
            { "dispute.status": { $in: ACTIVE_DISPUTES } },
            { disputeStatus: { $in: ACTIVE_DISPUTES } }
          ]
        },
        {
          $set: {
            "reconciliationRequests.$[target].status": nextStatus,
            "reconciliationRequests.$[target].reviewedBy": actorId,
            "reconciliationRequests.$[target].reviewedAt": reviewedAt,
            "reconciliationRequests.$[target].decision": decision,
            "reconciliationRequests.$[target].decisionReason": reason
          }
        },
        {
          session,
          arrayFilters: [{ "target.requestId": requestId, "target.status": { $in: REVIEWABLE_STATUSES } }]
        }
      );
      if (update.modifiedCount !== 1) {
        outcome = "conflict";
        return;
      }

      await db.collection("admin_audit_log").insertOne({
        action: "reconciliation_decision_recorded",
        actorId,
        actorRole: "super_admin",
        targetType: "order_reconciliation_request",
        orderId: orderObjectId,
        requestId,
        itemId: typeof target.itemId === "string" ? target.itemId : null,
        sellerId: typeof target.sellerId === "string" ? target.sellerId : null,
        decision,
        resultingStatus: nextStatus,
        reason,
        createdAt: reviewedAt,
        financialTransferInitiated: false
      }, { session });

      sellerIdToNotify = typeof target.sellerId === "string" ? target.sellerId : null;
      itemIdToNotify = typeof target.itemId === "string" ? target.itemId : null;
      outcome = "saved";
    });
    // Only treat the decision as saved after withTransaction confirms commit.
    const committedOutcome = outcome as "saved" | "not_found" | "conflict";
    transactionCommitted = committedOutcome === "saved";

    if (committedOutcome === "not_found") {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (!transactionCommitted) {
      return NextResponse.json({
        error: "This request cannot be decided. It may already have a decision, the order may be ineligible, or an active dispute may exist."
      }, { status: 409 });
    }

    if (sellerIdToNotify && ObjectId.isValid(sellerIdToNotify)) {
      await createOrderNotification(db, {
        recipientId: new ObjectId(sellerIdToNotify),
        orderId: orderObjectId.toString(),
        event: "reconciliation_decision_" + requestId + "_" + nextStatus,
        title: decision === "approve_manual_review" ? "Reconciliation decision recorded" : "Reconciliation request rejected",
        message: decision === "approve_manual_review"
          ? "A Super Admin approved your reconciliation request for manual review. Funds remain held; no payout transfer was initiated."
          : "A Super Admin rejected your reconciliation request. Funds remain held pending any separately authorized resolution; no payout transfer was initiated.",
        metadata: {
          requestId,
          itemId: itemIdToNotify,
          decision,
          status: nextStatus,
          payoutStatus: "held"
        }
      });
    }

    return NextResponse.json({
      ok: true,
      orderId,
      requestId,
      status: nextStatus,
      payoutStatus: "held",
      financialTransferInitiated: false,
      message: decision === "approve_manual_review"
        ? "Manual review decision recorded. Funds remain held; this does not authorize or initiate a payout transfer."
        : "Reconciliation request rejected. Funds remain held pending any separate, authorized resolution."
    });
  } catch (error) {
    console.error("Failed to record reconciliation decision:", error);
    return NextResponse.json({ error: "Could not safely record the decision and audit entry." }, { status: 500 });
  } finally {
    await session.endSession();
  }
}
