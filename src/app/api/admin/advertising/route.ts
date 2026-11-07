import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

async function requireAdmin(requireRecentMfa = false) {
  const [user, superAdmin] = await Promise.all([getCurrentUser(), getCurrentSuperAdmin({ requireRecentMfa })]);
  if (superAdmin) return { _id: superAdmin._id, role: "super_admin" as const, email: superAdmin.email };
  if (!hasPermission(user, "advertising:review")) return null;
  return user;
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  const db = await getDatabase();
  const [applications, approvedApplications, campaigns] = await Promise.all([
    db.collection("advertiser_applications").find({ status: "pending" }).sort({ createdAt: 1 }).limit(100).toArray(),
    db.collection("advertiser_applications").find({ status: "approved" }).sort({ updatedAt: -1 }).limit(100).toArray(),
    db.collection("advertising_campaigns").find({ $or: [{ status: "pending_review" }, { status: "approved", billingStatus: { $ne: "paid" }, pricingApprovedAt: { $exists: false } }] }).sort({ createdAt: 1 }).limit(100).toArray()
  ]);
  return NextResponse.json({ applications, approvedApplications, campaigns }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin(true);
  if (!admin) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const kind = body?.kind === "campaign" ? "campaign" : body?.kind === "application" ? "application" : null;
  const id = typeof body?.id === "string" ? body.id : "";
  const decision = body?.decision === "approve" ? "approve" : body?.decision === "reject" ? "reject" : null;
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const priceOnly = kind === "campaign" && body?.priceOnly === true;
  const approvedBudget = typeof body?.approvedBudget === "number" ? body.approvedBudget : Number.NaN;
  const approvedBudgetSubunits = Math.round(approvedBudget * 100);
  if (!kind || !ObjectId.isValid(id) || !decision) return NextResponse.json({ error: "Valid item type, id and decision are required." }, { status: 400 });
  if (kind === "campaign" && decision === "approve" &&
      (!Number.isFinite(approvedBudget) || approvedBudget <= 0 || Math.abs(approvedBudget * 100 - approvedBudgetSubunits) > 1e-7 || !Number.isSafeInteger(approvedBudgetSubunits) || approvedBudgetSubunits <= 0)) {
    return NextResponse.json({ error: "Enter the final approved campaign price in GHS (a positive amount with no more than two decimal places)." }, { status: 400 });
  }
  if (priceOnly && (kind !== "campaign" || decision !== "approve")) {
    return NextResponse.json({ error: "Only an approved campaign's missing price may be set with this action." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const collection = kind === "application" ? db.collection("advertiser_applications") : db.collection("advertising_campaigns");
  const pendingStatus = kind === "application" ? "pending" : "pending_review";
  const nextStatus = decision === "approve" ? "approved" : "rejected";
  const session = client.startSession();
  let updated = false;

  try {
    await session.withTransaction(async () => {
      // Reset inside the callback because MongoDB may retry a transient transaction.
      updated = false;
      const reviewedAt = new Date();
      const campaignPriceFields = kind === "campaign" && decision === "approve"
        ? {
            budget: Math.round(approvedBudget * 100) / 100,
            currency: "GHS",
            pricingApprovedAt: reviewedAt,
            pricingApprovedBy: admin._id,
            pricingApprovalVersion: 1
          }
        : {};
      const reviewFilter = priceOnly
        ? { _id: new ObjectId(id), status: "approved", billingStatus: { $ne: "paid" }, pricingApprovedAt: { $exists: false } }
        : { _id: new ObjectId(id), status: pendingStatus };
      const result = await collection.updateOne(
        reviewFilter,
        { $set: {
            ...(priceOnly ? {} : { status: nextStatus }),
            reviewNote: note,
            reviewedBy: admin._id,
            reviewedAt,
            updatedAt: reviewedAt,
            ...campaignPriceFields
          } },
        { session }
      );
      if (result.matchedCount !== 1) return;

      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        action: priceOnly ? "advertising_campaign_price_approved" : `advertising_${kind}_${nextStatus}`,
        targetId: new ObjectId(id),
        note,
        createdAt: reviewedAt
      }, { session });
      updated = true;
    });
  } finally {
    await session.endSession();
  }

  if (!updated) return NextResponse.json({ error: "Pending item not found; it may already have been reviewed." }, { status: 404 });
  return NextResponse.json({ ok: true, status: priceOnly ? "approved" : nextStatus, ...(kind === "campaign" && decision === "approve" ? { approvedBudget: Math.round(approvedBudget * 100) / 100, currency: "GHS" } : {}) });
}
