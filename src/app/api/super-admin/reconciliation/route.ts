import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const REVIEW_STATUSES = ["pending_manual_review", "under_review", "approved_pending_action"];

type ReconciliationRequest = {
  requestId?: string;
  itemId?: string;
  sellerId?: string;
  sellerName?: string;
  productName?: string;
  reason?: string;
  evidence?: string[];
  status?: string;
  requestedAt?: Date | string;
  deliveredAt?: Date | string;
  eligibleAfter?: Date | string;
};

export async function GET() {
  const user = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!user) {
    return NextResponse.json(
      { error: "Super-admin access required." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const rows = await db.collection("orders").aggregate([
    { $match: { "payment.status": "paid", status: { $nin: ["cancelled", "refunded"] }, "dispute.status": { $nin: ["open", "pending", "under_review", "escalated"] }, disputeStatus: { $nin: ["open", "pending", "under_review", "escalated"] }, "reconciliationRequests.status": { $in: REVIEW_STATUSES } } },
    { $unwind: "$reconciliationRequests" },
    { $match: { "reconciliationRequests.status": { $in: REVIEW_STATUSES } } },
    { $sort: { "reconciliationRequests.requestedAt": -1 } },
    { $limit: 100 },
    {
      $project: {
        _id: 1,
        orderStatus: "$status",
        paymentStatus: "$payment.status",
        request: "$reconciliationRequests"
      }
    }
  ]).toArray();

  const requests = rows.map((row) => {
    const request = row.request as ReconciliationRequest;
    return {
      orderId: row._id instanceof ObjectId ? row._id.toString() : String(row._id),
      orderStatus: typeof row.orderStatus === "string" ? row.orderStatus : "unknown",
      paymentStatus: typeof row.paymentStatus === "string" ? row.paymentStatus : "unknown",
      requestId: request.requestId || "",
      itemId: request.itemId || "",
      sellerId: request.sellerId || "",
      sellerName: request.sellerName || "Seller",
      productName: request.productName || "Product",
      reason: request.reason || "",
      evidence: Array.isArray(request.evidence) ? request.evidence.filter((item): item is string => typeof item === "string").slice(0, 10) : [],
      status: request.status || "unknown",
      requestedAt: request.requestedAt || null,
      deliveredAt: request.deliveredAt || null,
      eligibleAfter: request.eligibleAfter || null,
      payoutDecision: "manual_review_required"
    };
  });

  return NextResponse.json(
    { requests, count: requests.length, limit: 100, automaticPayoutEnabled: false },
    { headers: { "Cache-Control": "no-store" } }
  );
}
