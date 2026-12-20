import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, complaintStatusChange } from "@/lib/complaints.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const PAGE_SIZE = 25;

/** Complaint queue with the reporter and, for payment complaints, the promotion's payment state. */
export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const params = new URL(request.url).searchParams;
  const status = params.get("status") || "open";
  const page = Number(params.get("page") || 1);
  if (!Number.isSafeInteger(page) || page < 1 || !["open", "all", ...COMPLAINT_STATUSES].includes(status)) {
    return NextResponse.json({ error: "Invalid complaint filter." }, { status: 400, headers: NO_STORE });
  }
  const filter = status === "all" ? {} : status === "open" ? { status: { $in: ["submitted", "under_review"] } } : { status };
  const db = await getDatabase();
  const complaints = db.collection("user_complaints");
  const [rows, total, statusCounts] = await Promise.all([
    complaints.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    complaints.countDocuments(filter),
    complaints.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray()
  ]);
  const ids = (key: string) => [...new Map(rows.map(row => row[key]).filter(value => value instanceof ObjectId).map(value => [value.toString(), value as ObjectId])).values()];
  const userIds = [...ids("reporterId"), ...ids("targetAccountId")];
  const campaignIds = ids("campaignId");
  const [users, campaigns] = await Promise.all([
    userIds.length ? db.collection("users").find({ _id: { $in: userIds } }, { projection: { firstName: 1, surname: 1, phone: 1, email: 1, role: 1 } }).toArray() : [],
    campaignIds.length ? db.collection("advertising_campaigns").find({ _id: { $in: campaignIds } }, { projection: { name: 1, status: 1, billingStatus: 1, budget: 1, "payment.reference": 1 } }).toArray() : []
  ]);
  const userById = new Map(users.map(user => [user._id.toString(), user]));
  const campaignById = new Map(campaigns.map(campaign => [campaign._id.toString(), campaign]));
  const person = (id: unknown) => {
    const user = id instanceof ObjectId ? userById.get(id.toString()) : null;
    return user ? { id: user._id.toString(), name: [user.firstName, user.surname].filter(Boolean).join(" ") || "Unnamed account", phone: typeof user.phone === "string" ? user.phone : null, email: typeof user.email === "string" ? user.email : null, role: String(user.role || "") } : null;
  };
  await db.collection("admin_audit_log").insertOne({ actorId: admin._id, actorType: "super_admin", action: "complaint_queue_viewed", filter: status, page, createdAt: new Date() });
  return NextResponse.json({
    items: rows.map(row => {
      const campaign = row.campaignId instanceof ObjectId ? campaignById.get(row.campaignId.toString()) : null;
      return {
        id: row._id.toString(),
        category: String(row.category || "other"),
        categoryLabel: COMPLAINT_CATEGORIES[String(row.category)] || COMPLAINT_CATEGORIES.other,
        description: String(row.description || ""),
        paymentReference: String(row.paymentReference || ""),
        subject: String(row.subject || ""),
        status: String(row.status || "submitted"),
        resolutionNote: typeof row.resolutionNote === "string" ? row.resolutionNote : "",
        evidenceCount: Array.isArray(row.evidenceKeys) ? Math.min(row.evidenceKeys.length, 3) : 0,
        reporter: person(row.reporterId),
        targetAccount: person(row.targetAccountId),
        campaign: campaign ? { id: campaign._id.toString(), name: String(campaign.name || "Promotion"), status: String(campaign.status || ""), billingStatus: String(campaign.billingStatus || ""), price: typeof campaign.budget === "number" ? campaign.budget : null, paymentReference: typeof campaign.payment?.reference === "string" ? campaign.payment.reference : "" } : null,
        createdAt: row.createdAt ?? null,
        updatedAt: row.updatedAt ?? null
      };
    }),
    counts: Object.fromEntries(statusCounts.map(row => [String(row._id || "unknown"), Number(row.count || 0)])),
    pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) }
  }, { headers: NO_STORE });
}

/** Move a complaint forward with a note the user sees; optionally link the account it is about. */
export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: NO_STORE });
  const id = typeof parsed.value.id === "string" ? parsed.value.id : "";
  const targetAccountText = typeof parsed.value.targetAccountId === "string" ? parsed.value.targetAccountId.trim() : "";
  if (!ObjectId.isValid(id) || (targetAccountText && !ObjectId.isValid(targetAccountText))) {
    return NextResponse.json({ error: "Provide a valid complaint and, if linking an account, a valid account record ID." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const client = await getMongoClient();
  const session = client.startSession();
  const complaints = db.collection("user_complaints");
  let outcome: { ok: true; status: string; reporterId: unknown; note: string } | { ok: false; error: string; code: number } = { ok: false, error: "Complaint not found.", code: 404 };
  try {
    await session.withTransaction(async () => {
      const complaint = await complaints.findOne({ _id: new ObjectId(id) }, { session });
      if (!complaint) { outcome = { ok: false, error: "Complaint not found.", code: 404 }; return; }
      const change = complaintStatusChange(complaint.status, parsed.value.status, parsed.value.note);
      if (!change.ok) { outcome = { ok: false, error: change.error, code: 409 }; return; }
      let targetAccountId: ObjectId | null = null;
      if (targetAccountText) {
        const target = await db.collection("users").findOne({ _id: new ObjectId(targetAccountText), role: { $in: ["buyer", "seller"] } }, { session, projection: { _id: 1 } });
        if (!target) { outcome = { ok: false, error: "The linked account was not found.", code: 404 }; return; }
        targetAccountId = target._id;
      }
      const now = new Date();
      const updated = await complaints.updateOne(
        { _id: complaint._id, status: complaint.status },
        {
          $set: { status: change.status, resolutionNote: change.note, handledBy: admin._id, updatedAt: now, ...(targetAccountId ? { targetAccountId } : {}) },
          $push: { history: { status: change.status, at: now, by: admin._id } } as never
        },
        { session }
      );
      if (updated.matchedCount !== 1) { outcome = { ok: false, error: "This complaint changed. Refresh and try again.", code: 409 }; return; }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "complaint_status_changed", targetType: "user_complaint", targetId: complaint._id,
        previousStatus: complaint.status, nextStatus: change.status, note: change.note, linkedAccountId: targetAccountId, createdAt: now
      }, { session });
      outcome = { ok: true, status: change.status, reporterId: complaint.reporterId, note: change.note };
    });
  } finally {
    await session.endSession();
  }
  const result = outcome as { ok: true; status: string; reporterId: unknown; note: string } | { ok: false; error: string; code: number };
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.code, headers: NO_STORE });
  try {
    const key = `complaint-status:${id}:${result.status}`;
    const title = result.status === "under_review" ? "Your complaint is being reviewed" : result.status === "resolved" ? "Your complaint was resolved" : "Your complaint was closed";
    await db.collection("notifications").updateOne(
      { key },
      { $setOnInsert: { key, recipientId: result.reporterId, type: "account_update", event: `complaint_${result.status}`, title, message: result.note.slice(0, 300), metadata: { href: "/account/complaints" }, read: false, createdAt: new Date() } },
      { upsert: true }
    );
  } catch {
    // The decision and its audit record are saved; the notice is best-effort.
  }
  return NextResponse.json({ ok: true, status: result.status }, { headers: NO_STORE });
}
