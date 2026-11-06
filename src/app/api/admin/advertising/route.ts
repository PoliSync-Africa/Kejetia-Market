import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const [user, superAdmin] = await Promise.all([getCurrentUser(), getCurrentSuperAdmin()]);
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
    db.collection("advertising_campaigns").find({ status: "pending_review" }).sort({ createdAt: 1 }).limit(100).toArray()
  ]);
  return NextResponse.json({ applications, approvedApplications, campaigns }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin();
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
  if (!kind || !ObjectId.isValid(id) || !decision) return NextResponse.json({ error: "Valid item type, id and decision are required." }, { status: 400 });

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
      const result = await collection.updateOne(
        { _id: new ObjectId(id), status: pendingStatus },
        { $set: { status: nextStatus, reviewNote: note, reviewedBy: admin._id, reviewedAt, updatedAt: reviewedAt } },
        { session }
      );
      if (result.matchedCount !== 1) return;

      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        action: `advertising_${kind}_${nextStatus}`,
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
  return NextResponse.json({ ok: true, status: nextStatus });
}
