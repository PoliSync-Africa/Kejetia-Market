import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function requireRecentSuperAdmin() {
  return getCurrentSuperAdmin({ requireRecentMfa: true });
}

export async function GET(request: Request) {
  const admin = await requireRecentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const url = new URL(request.url);\n  const parsePage = (key: string) => { const value = Number(url.searchParams.get(key) || "1"); return Number.isSafeInteger(value) && value > 0 ? Math.min(value, 100000) : 1; };\n  const campaignPage = parsePage("campaignPage");\n  const investigationPage = parsePage("investigationPage");\n  const pageSize = 25;\n  const db = await getDatabase();\n  const campaignsCollection = db.collection("advertising_campaigns");\n  const investigationsCollection = db.collection("advertising_investigations");\n  const [campaigns, campaignTotal, statusCounts, billingCounts, paidCampaigns, otherCurrencyPaidCount, investigations, investigationTotal] = await Promise.all([\n    campaignsCollection.find({})\n      .project({ name: 1, businessName: 1, placement: 1, objective: 1, status: 1, billingStatus: 1, budget: 1, currency: 1, startAt: 1, endAt: 1, pricingApprovedAt: 1, createdAt: 1, updatedAt: 1, reviewNote: 1 })\n      .sort({ updatedAt: -1, _id: -1 }).skip((campaignPage - 1) * pageSize).limit(pageSize).toArray(),\n    campaignsCollection.countDocuments({}),
    campaignsCollection.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    campaignsCollection.aggregate([{ $group: { _id: "$billingStatus", count: { $sum: 1 } } }]).toArray(),
    campaignsCollection.find({ billingStatus: "paid", currency: "GHS", budget: { $type: "number" } }).project({ budget: 1 }).toArray(),\n    campaignsCollection.countDocuments({ billingStatus: "paid", currency: { $nin: ["GHS"] } }),\n    investigationsCollection.find({})\n      .project({ campaignId: 1, campaignName: 1, reason: 1, evidenceSummary: 1, evidenceRefs: 1, status: 1, outcome: 1, openedBy: 1, openedAt: 1, updatedAt: 1, resolutionNote: 1 })\n      .sort({ updatedAt: -1, _id: -1 }).skip((investigationPage - 1) * pageSize).limit(pageSize).toArray(),\n    investigationsCollection.countDocuments({})\n  ]);\n\n  const paidBudgetGhs = paidCampaigns.reduce((sum, item) => sum + (typeof item.budget === "number" && Number.isFinite(item.budget) ? item.budget : 0), 0);
  const asCounts = (rows: Array<{ _id?: unknown; count?: number }>) => Object.fromEntries(rows.map(row => [String(row._id || "unknown"), Number(row.count || 0)]));
  return NextResponse.json({
    campaigns,\n    investigations,\n    pagination: { pageSize, campaigns: { page: campaignPage, total: campaignTotal, totalPages: Math.max(1, Math.ceil(campaignTotal / pageSize)) }, investigations: { page: investigationPage, total: investigationTotal, totalPages: Math.max(1, Math.ceil(investigationTotal / pageSize)) } },\n    metrics: {\n      campaignCount: campaignTotal,
      statusCounts: asCounts(statusCounts),
      billingCounts: asCounts(billingCounts),
      paidBudgetGhs: Math.round(paidBudgetGhs * 100) / 100,\n      paidCampaignsOtherCurrencyCount: otherCurrencyPaidCount,
      performance: { impressions: null, clicks: null, conversions: null, note: "Not available: validated, deduplicated campaign event tracking is not currently established." }
    }
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await requireRecentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const body = parsed.value;
  const id = typeof body.id === "string" ? body.id : "";
  const action = body.action;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ObjectId.isValid(id) || !["pause", "resume", "end"].includes(String(action))) {
    return NextResponse.json({ error: "Provide a valid campaign ID and lifecycle action." }, { status: 400 });
  }
  if (note.length < 10) return NextResponse.json({ error: "Provide a reason of at least 10 characters for the audit record." }, { status: 400 });

  const db = await getDatabase();
  const client = await getMongoClient();
  const campaigns = db.collection("advertising_campaigns");
  const session = client.startSession();
  let outcome: { ok: boolean; status?: string; error?: string } = { ok: false, error: "Campaign not found." };
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const campaign = await campaigns.findOne({ _id: new ObjectId(id) }, { session });
      if (!campaign) { outcome = { ok: false, error: "Campaign not found." }; return; }
      let nextStatus: string;
      if (action === "pause") {
        if (!["approved", "active"].includes(String(campaign.status))) { outcome = { ok: false, error: "Only approved or active campaigns can be paused." }; return; }\n        if (!["paid", "configured"].includes(String(campaign.billingStatus))) { outcome = { ok: false, error: "Campaigns must have an eligible billing state before they can be paused. Unpaid campaigns must remain eligible for payment processing." }; return; }\n        nextStatus = "paused";
      } else if (action === "resume") {
        if (campaign.status !== "paused") { outcome = { ok: false, error: "Only paused campaigns can be resumed." }; return; }
        if (campaign.billingStatus !== "paid" && campaign.billingStatus !== "configured") { outcome = { ok: false, error: "Campaign must have a confirmed eligible billing state before resuming." }; return; }
        if (!(campaign.endAt instanceof Date) || campaign.endAt <= now) { outcome = { ok: false, error: "Expired campaigns cannot be resumed." }; return; }
        nextStatus = campaign.startAt instanceof Date && campaign.startAt > now ? "approved" : "active";
      } else {
        if (["ended", "rejected"].includes(String(campaign.status))) { outcome = { ok: false, error: "This campaign is already ended or rejected." }; return; }
        nextStatus = "ended";
      }
      const updated = await campaigns.updateOne(
        { _id: campaign._id, status: campaign.status, updatedAt: campaign.updatedAt ?? null },
        { $set: { status: nextStatus, updatedAt: now, lifecycleUpdatedAt: now, lifecycleUpdatedBy: admin._id, lifecycleNote: note } },
        { session }
      );
      if (updated.matchedCount !== 1) { outcome = { ok: false, error: "Campaign changed concurrently. Refresh and try again." }; return; }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, action: `advertising_campaign_${String(action)}`, targetId: campaign._id,
        note, previousStatus: campaign.status, nextStatus, createdAt: now
      }, { session });
      outcome = { ok: true, status: nextStatus };
    });
  } finally {
    await session.endSession();
  }
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.error === "Campaign not found." ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ok: true, status: outcome.status }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const admin = await requireRecentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const body = parsed.value;
  const campaignId = typeof body.campaignId === "string" ? body.campaignId : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 120) : "";
  const evidenceSummary = typeof body.evidenceSummary === "string" ? body.evidenceSummary.trim().slice(0, 2000) : "";
  const evidenceRefs = Array.isArray(body.evidenceRefs)
    ? body.evidenceRefs.filter((value): value is string => typeof value === "string").map(value => value.trim().slice(0, 200)).filter(Boolean).slice(0, 10)
    : [];
  if (!ObjectId.isValid(campaignId) || reason.length < 5 || evidenceSummary.length < 20 || evidenceRefs.length === 0) {
    return NextResponse.json({ error: "Select a campaign and provide a reason, an evidence summary (at least 20 characters), and at least one evidence reference." }, { status: 400 });
  }

  const db = await getDatabase();
  const client = await getMongoClient();
  const session = client.startSession();
  const investigationState: { id: ObjectId | null } = { id: null };
  try {
    await session.withTransaction(async () => {
      const campaign = await db.collection("advertising_campaigns").findOne({ _id: new ObjectId(campaignId) }, { session, projection: { name: 1 } });
      if (!campaign) return;
      const now = new Date();
      const result = await db.collection("advertising_investigations").insertOne({
        campaignId: campaign._id, campaignName: String(campaign.name || "Unnamed campaign"),
        reason, evidenceSummary, evidenceRefs, status: "open", outcome: null,
        openedBy: admin._id, openedAt: now, updatedAt: now
      }, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, action: "advertising_investigation_opened", targetId: result.insertedId,
        campaignId: campaign._id, note: reason, evidenceReferenceCount: evidenceRefs.length, createdAt: now
      }, { session });
      investigationState.id = result.insertedId;
    });
  } finally {
    await session.endSession();
  }
  if (!investigationState.id) return NextResponse.json({ error: "Campaign not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ok: true, id: investigationState.id.toString(), status: "open" }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
