import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { COMPLAINT_CATEGORIES, MAX_OPEN_COMPLAINTS, OPEN_COMPLAINT_STATUSES, validateComplaint } from "@/lib/complaints.mjs";
import { validateComplaintEvidenceKeys } from "@/lib/kejetia-assist-rules.mjs";
import { recordBusinessEvent } from "@/lib/business-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

/** A signed-in buyer or vendor's own complaints, newest first. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your complaints." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const items = await db.collection("user_complaints")
    .find({ reporterId: user._id })
    .project({ category: 1, description: 1, paymentReference: 1, subject: 1, campaignId: 1, status: 1, resolutionNote: 1, evidenceKeys: 1, createdAt: 1, updatedAt: 1 })
    .sort({ createdAt: -1, _id: -1 }).limit(50).toArray();
  return NextResponse.json({
    items: items.map(item => ({
      id: item._id.toString(),
      category: String(item.category || "other"),
      categoryLabel: COMPLAINT_CATEGORIES[String(item.category)] || COMPLAINT_CATEGORIES.other,
      description: String(item.description || ""),
      paymentReference: String(item.paymentReference || ""),
      subject: String(item.subject || ""),
      status: String(item.status || "submitted"),
      resolutionNote: typeof item.resolutionNote === "string" ? item.resolutionNote : "",
      evidenceCount: Array.isArray(item.evidenceKeys) ? item.evidenceKeys.length : 0,
      createdAt: item.createdAt ?? null,
      updatedAt: item.updatedAt ?? null
    }))
  }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to send a complaint." }, { status: 401, headers: NO_STORE });
  if (user.role !== "buyer" && user.role !== "seller") {
    return NextResponse.json({ error: "Complaints are for buyer and vendor accounts." }, { status: 403, headers: NO_STORE });
  }
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: NO_STORE });
  const complaint = validateComplaint(parsed.value);
  if (!complaint.ok) return NextResponse.json({ error: complaint.error }, { status: 400, headers: NO_STORE });
  // Evidence must be photos this same user uploaded to their own private folder.
  const evidence = validateComplaintEvidenceKeys((parsed.value as Record<string, unknown>).evidenceKeys, user._id.toString());
  if (!evidence.ok) return NextResponse.json({ error: evidence.error }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  const complaints = db.collection("user_complaints");
  const open = await complaints.countDocuments({ reporterId: user._id, status: { $in: [...OPEN_COMPLAINT_STATUSES] } });
  if (open >= MAX_OPEN_COMPLAINTS) {
    return NextResponse.json({ error: `You already have ${MAX_OPEN_COMPLAINTS} complaints waiting. We will reply to those first.` }, { status: 429, headers: NO_STORE });
  }
  let campaignId: ObjectId | null = null;
  if (complaint.value.campaignId) {
    const campaign = await db.collection("advertising_campaigns").findOne(
      { _id: new ObjectId(complaint.value.campaignId), advertiserUserId: user._id },
      { projection: { _id: 1 } }
    );
    if (!campaign) return NextResponse.json({ error: "Choose one of your own promotions." }, { status: 400, headers: NO_STORE });
    campaignId = campaign._id;
  }

  const now = new Date();
  const result = await complaints.insertOne({
    reporterId: user._id, reporterRole: user.role,
    category: complaint.value.category, description: complaint.value.description,
    paymentReference: complaint.value.paymentReference, subject: complaint.value.subject,
    campaignId, targetAccountId: null, evidenceKeys: evidence.keys,
    status: "submitted", resolutionNote: "",
    history: [{ status: "submitted", at: now }],
    createdAt: now, updatedAt: now
  });
  try {
    const key = `complaint-submitted:${result.insertedId.toString()}`;
    await db.collection("notifications").updateOne(
      { key },
      { $setOnInsert: { key, recipientId: user._id, type: "account_update", event: "complaint_submitted", title: "Complaint received", message: "We received your complaint and will review it. You can follow its progress from your account.", metadata: { href: "/account/complaints" }, read: false, createdAt: now } },
      { upsert: true }
    );
  } catch {
    // The complaint is saved; a missing notice must not undo it.
  }
  await recordBusinessEvent(db, "complaint_submission", `complaint_submission:${result.insertedId.toString()}`, { category: complaint.value.category, role: user.role, evidenceCount: evidence.keys.length });
  return NextResponse.json({ ok: true, id: result.insertedId.toString(), status: "submitted" }, { status: 201, headers: NO_STORE });
}
