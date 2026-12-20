import { ObjectId } from "mongodb";
import { recordBusinessEvent } from "@/lib/business-events";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { resolveCampaignCta } from "@/lib/advertising-cta";
import { manualAdPaymentDecision } from "@/lib/advertising-rules.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function requireRecentSuperAdmin() {
  return getCurrentSuperAdmin({ requireRecentMfa: true });
}

export async function GET(request: Request) {
  const admin = await requireRecentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const url = new URL(request.url);
  const parsePage = (key: string) => { const value = Number(url.searchParams.get(key) || "1"); return Number.isSafeInteger(value) && value > 0 ? Math.min(value, 100000) : 1; };
  const campaignPage = parsePage("campaignPage");
  const investigationPage = parsePage("investigationPage");
  const pageSize = 25;
  const db = await getDatabase();
  const campaignsCollection = db.collection("advertising_campaigns");
  const investigationsCollection = db.collection("advertising_investigations");
  const businessAccountsCollection = db.collection("advertiser_applications");
  const [campaigns, campaignTotal, statusCounts, billingCounts, paidCampaigns, otherCurrencyPaidCount, investigations, investigationTotal, businessAccountTotal, businessAccountStatusCounts, businessAccountItems] = await Promise.all([
    campaignsCollection.find({})
      .project({ name: 1, businessName: 1, placement: 1, objective: 1, creativeText: 1, destinationUrl: 1, ctaType: 1, ctaTarget: 1, "payment.reference": 1, "payment.amount": 1, "payment.initializedAt": 1, "payment.manualVerification.evidenceReference": 1, status: 1, billingStatus: 1, budget: 1, currency: 1, startAt: 1, endAt: 1, pricingApprovedAt: 1, adminCompedAt: 1, createdAt: 1, updatedAt: 1, reviewNote: 1 })
      .sort({ updatedAt: -1, _id: -1 }).skip((campaignPage - 1) * pageSize).limit(pageSize).toArray(),
    campaignsCollection.countDocuments({}),
    campaignsCollection.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    campaignsCollection.aggregate([{ $group: { _id: "$billingStatus", count: { $sum: 1 } } }]).toArray(),
    campaignsCollection.find({ billingStatus: "paid", currency: "GHS", budget: { $type: "number" } }).project({ budget: 1 }).toArray(),
    campaignsCollection.countDocuments({ billingStatus: "paid", currency: { $nin: ["GHS"] } }),
    investigationsCollection.find({})
      .project({ campaignId: 1, campaignName: 1, reason: 1, evidenceSummary: 1, evidenceRefs: 1, status: 1, outcome: 1, openedBy: 1, openedAt: 1, updatedAt: 1, resolutionNote: 1 })
      .sort({ updatedAt: -1, _id: -1 }).skip((investigationPage - 1) * pageSize).limit(pageSize).toArray(),
    investigationsCollection.countDocuments({}),
    businessAccountsCollection.countDocuments({}),
    businessAccountsCollection.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    businessAccountsCollection.find({}).project({ businessName: 1, category: 1, country: 1, status: 1, createdAt: 1, updatedAt: 1 }).sort({ updatedAt: -1, _id: -1 }).limit(10).toArray()
  ]);

  const paidBudgetGhs = paidCampaigns.reduce((sum, item) => sum + (typeof item.budget === "number" && Number.isFinite(item.budget) ? item.budget : 0), 0);
  const performanceCounts = await db.collection("advertising_campaign_events").aggregate([{ $group: { _id: "$eventType", count: { $sum: 1 } } }]).toArray();
  const performanceByType = asEventCounts(performanceCounts);
  const performanceImpressions = performanceByType.impression || 0;
  const performanceClicks = performanceByType.click || 0;
  const asCounts = (rows: Array<{ _id?: unknown; count?: number }>) => Object.fromEntries(rows.map(row => [String(row._id || "unknown"), Number(row.count || 0)]));
  function asEventCounts(rows: Array<{ _id?: unknown; count?: number }>) { return Object.fromEntries(rows.map(row => [String(row._id || "unknown"), Number(row.count || 0)])) as Record<string, number>; }
  return NextResponse.json({
    campaigns,
    investigations,
    businessAccounts: { items: businessAccountItems },
    pagination: { pageSize, campaigns: { page: campaignPage, total: campaignTotal, totalPages: Math.max(1, Math.ceil(campaignTotal / pageSize)) }, investigations: { page: investigationPage, total: investigationTotal, totalPages: Math.max(1, Math.ceil(investigationTotal / pageSize)) } },
    metrics: {
      campaignCount: campaignTotal,
      statusCounts: asCounts(statusCounts),
      billingCounts: asCounts(billingCounts),
      paidBudgetGhs: Math.round(paidBudgetGhs * 100) / 100,
      paidCampaignsOtherCurrencyCount: otherCurrencyPaidCount,
      businessAccounts: { total: businessAccountTotal, statusCounts: asCounts(businessAccountStatusCounts) },
      performance: { impressions: performanceImpressions, clicks: performanceClicks, conversions: null, ctr: performanceImpressions > 0 ? Math.round(performanceClicks / performanceImpressions * 10000) / 100 : 0, metricBasis: "consented unique visitors per UTC day", note: "Impressions and clicks are deduplicated per consented visitor, campaign, event type, and UTC day. Conversions are not instrumented." }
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
  if (!ObjectId.isValid(id) || !["pause", "resume", "end", "approve", "reject", "publish_free", "edit", "confirm_manual_payment"].includes(String(action))) {
    return NextResponse.json({ error: "Provide a valid campaign ID and supported campaign action." }, { status: 400 });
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
      let auditAction = `advertising_campaign_${String(action)}`;
      let extraSet: Record<string, unknown> = {};
      let manualPayment: { reference: string; evidenceReference: string; amount: number } | null = null;
      if (action === "confirm_manual_payment") {
        // Only for an advertiser who paid while Paystack never confirmed it: the
        // Super Admin records the evidence reviewed from the advertiser's report.
        const decision = manualAdPaymentDecision(campaign, { reference: body.evidenceReference, note }, now);
        if (!decision.ok) { outcome = { ok: false, error: decision.error }; return; }
        nextStatus = decision.nextStatus;
        auditAction = "advertising_campaign_payment_confirmed_manually";
        manualPayment = { reference: String(campaign.payment.reference), evidenceReference: decision.reference, amount: decision.amount };
        extraSet = {
          billingStatus: "paid", "payment.status": "paid_manually_verified", "payment.verifiedAt": now,
          "payment.manualVerification": { confirmedBy: admin._id, confirmedAt: now, evidenceReference: decision.reference, note: decision.note }
        };
      } else if (action === "approve") {
        if (!["pending_review", "rejected", "approved"].includes(String(campaign.status))) { outcome = { ok: false, error: "Only campaigns awaiting review, rejected campaigns, or approved campaigns can be approved." }; return; }
        if (!(campaign.startAt instanceof Date) || !(campaign.endAt instanceof Date) || campaign.endAt <= now) { outcome = { ok: false, error: "Campaign dates are missing or expired; edit the campaign dates before approval." }; return; }
        if (!(typeof campaign.budget === "number" && Number.isFinite(campaign.budget) && (campaign.budget > 0 || campaign.billingStatus === "admin_comped"))) { outcome = { ok: false, error: "Set a positive final campaign price before approval, or use Publish free to waive it." }; return; }
        nextStatus = "approved";
        extraSet = { pricingApprovedAt: now, pricingApprovedBy: admin._id, reviewNote: typeof body.note === "string" ? body.note.trim().slice(0, 500) : "Approved by Super Admin" };
      } else if (action === "reject") {
        if (["ended", "rejected"].includes(String(campaign.status))) { outcome = { ok: false, error: "This campaign is already ended or rejected." }; return; }
        nextStatus = "rejected";
        extraSet = { reviewNote: note };
      } else if (action === "publish_free") {
        if (!["pending_review", "approved", "paused", "rejected"].includes(String(campaign.status))) { outcome = { ok: false, error: "This campaign cannot be published from its current status." }; return; }
        if (["paid", "payment_pending"].includes(String(campaign.billingStatus))) { outcome = { ok: false, error: "Paid campaigns and campaigns with an in-flight payment cannot be waived. Reconcile or resolve the existing payment first." }; return; }
        if (!(campaign.startAt instanceof Date) || !(campaign.endAt instanceof Date) || campaign.endAt <= now) { outcome = { ok: false, error: "Campaign dates are missing or expired; edit the campaign dates before publishing." }; return; }
        nextStatus = "approved";
        auditAction = "advertising_campaign_published_free";
        extraSet = { billingStatus: "admin_comped", pricingApprovedAt: now, pricingApprovedBy: admin._id, adminCompedAt: now, adminCompedBy: admin._id, adminCompedReason: note, reviewNote: typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 500) : "Published free by Super Admin" };
      } else if (action === "edit") {
        if (["ended"].includes(String(campaign.status))) { outcome = { ok: false, error: "Ended campaigns cannot be edited." }; return; }
        const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : String(campaign.name || "");
        const objective = typeof body.objective === "string" ? body.objective.trim().slice(0, 80) : String(campaign.objective || "");
        const placement = typeof body.placement === "string" ? body.placement : String(campaign.placement || "");
        const allowedPlacements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
        const startAt = typeof body.startAt === "string" ? new Date(body.startAt) : campaign.startAt;
        const endAt = typeof body.endAt === "string" ? new Date(body.endAt) : campaign.endAt;
        if (body.budget !== undefined && (typeof body.budget !== "number" && typeof body.budget !== "string" || typeof body.budget === "string" && body.budget.trim() === "")) { outcome = { ok: false, error: "Enter a valid campaign price. Leave the field unchanged to keep the current price." }; return; }
        const budget = body.budget === undefined ? campaign.budget : Number(body.budget);
        if (body.budget !== undefined && budget <= 0 && campaign.billingStatus !== "admin_comped") { outcome = { ok: false, error: "Campaign prices must be positive unless the campaign already has an audited Super Admin fee waiver. Use Publish free to waive a fee." }; return; }
        const creativeText = body.creativeText === undefined ? String(campaign.creativeText || "") : typeof body.creativeText === "string" ? body.creativeText.trim().slice(0, 180) : "";
        const creativeUrl = body.creativeUrl === undefined ? "" : typeof body.creativeUrl === "string" ? body.creativeUrl.trim() : "";
        const keepExistingCreative = body.creativeUrl === undefined && placement === String(campaign.placement || "") && placement !== "top_strip";
        const destinationUrl = body.destinationUrl === undefined ? String(campaign.destinationUrl || "") : typeof body.destinationUrl === "string" ? body.destinationUrl.trim() : "";
        let safeCreativeUrl = keepExistingCreative ? String(campaign.creativeUrl || "") : "";
        if (placement === "top_strip") {
          if (!creativeText || creativeUrl) { outcome = { ok: false, error: "Top carousel campaigns require text only and no image URL." }; return; }
        } else if (!keepExistingCreative) {
          const configured = process.env.R2_PUBLIC_URL;
          try {
            const base = new URL(configured || "");
            const candidate = new URL(creativeUrl);
            if (base.protocol !== "https:" || candidate.protocol !== "https:" || candidate.origin !== base.origin || candidate.search || candidate.hash || !candidate.pathname.startsWith(base.pathname.replace(/\/+$/, "") + "/campaigns/") || !/\.(?:webp|jpg|gif)$/i.test(candidate.pathname)) throw new Error("invalid creative");
            safeCreativeUrl = candidate.toString();
          } catch { outcome = { ok: false, error: "Image placements require a secure campaign image in the configured R2 bucket." }; return; }
        }
        // Super Admin sets the same action choices as advertisers: website, message, call or WhatsApp.
        const cta = await resolveCampaignCta(db, body.ctaType !== undefined
          ? { ctaType: body.ctaType, ctaTarget: body.ctaTarget }
          : body.destinationUrl !== undefined ? { ctaType: "website", ctaTarget: destinationUrl } : { ctaType: campaign.ctaType, ctaTarget: campaign.ctaTarget, destinationUrl }, null);
        if (!cta.ok) { outcome = { ok: false, error: cta.error }; return; }
        const safeDestination = cta.destinationUrl;
        if (!name || !objective || !allowedPlacements.includes(placement) || !(startAt instanceof Date) || Number.isNaN(startAt.getTime()) || !(endAt instanceof Date) || Number.isNaN(endAt.getTime()) || endAt <= startAt || typeof budget !== "number" || !Number.isFinite(budget) || budget < 0) { outcome = { ok: false, error: "Provide a name, objective, valid placement, dates and non-negative final price." }; return; }
        nextStatus = campaign.status === "rejected" ? "pending_review" : String(campaign.status);
        extraSet = { name, objective, placement, startAt, endAt, budget: Math.round(budget * 100) / 100, currency: "GHS", creativeText, creativeUrl: safeCreativeUrl, destinationUrl: safeDestination, ctaType: cta.ctaType, ctaTarget: cta.ctaTarget, adminEditedAt: now, adminEditedBy: admin._id };
        if (campaign.status === "rejected") extraSet.reviewNote = "";
        auditAction = "advertising_campaign_admin_edited";
      } else if (action === "pause") {
        if (!["approved", "active"].includes(String(campaign.status))) { outcome = { ok: false, error: "Only approved or active campaigns can be paused." }; return; }
        if (!["paid", "configured", "admin_comped"].includes(String(campaign.billingStatus))) { outcome = { ok: false, error: "Campaigns must have an eligible billing state before they can be paused. Unpaid campaigns must remain eligible for payment processing." }; return; }
        nextStatus = "paused";
      } else if (action === "resume") {
        if (campaign.status !== "paused") { outcome = { ok: false, error: "Only paused campaigns can be resumed." }; return; }
        if (!["paid", "configured", "admin_comped"].includes(String(campaign.billingStatus))) { outcome = { ok: false, error: "Campaign must have a confirmed eligible billing state before resuming." }; return; }
        if (!(campaign.endAt instanceof Date) || campaign.endAt <= now) { outcome = { ok: false, error: "Expired campaigns cannot be resumed." }; return; }
        nextStatus = campaign.startAt instanceof Date && campaign.startAt > now ? "approved" : "active";
      } else {
        if (["ended", "rejected"].includes(String(campaign.status))) { outcome = { ok: false, error: "This campaign is already ended or rejected." }; return; }
        nextStatus = "ended";
      }
      const updated = await campaigns.updateOne(
        { _id: campaign._id, status: campaign.status, updatedAt: campaign.updatedAt ?? null, ...(action === "publish_free" ? { billingStatus: { $nin: ["paid", "payment_pending"] } } : {}), ...(manualPayment ? { billingStatus: "payment_pending", "payment.reference": manualPayment.reference } : {}) },
        { $set: { ...extraSet, status: nextStatus, updatedAt: now, lifecycleUpdatedAt: now, lifecycleUpdatedBy: admin._id, lifecycleNote: note } },
        { session }
      );
      if (updated.matchedCount !== 1) { outcome = { ok: false, error: "Campaign changed concurrently. Refresh and try again." }; return; }
      if (manualPayment) {
        // Append-only record of the hand-confirmed payment, kept apart from provider-verified entries.
        // If Paystack's own verification already reached the ledger, keep that entry and add nothing.
        const ledger = db.collection("advertising_billing_ledger");
        const alreadyRecorded = await ledger.findOne({ provider: "paystack", reference: manualPayment.reference }, { session, projection: { _id: 1 } });
        if (!alreadyRecorded) await ledger.insertOne({
          provider: "paystack", reference: manualPayment.reference, transactionId: `manual:${manualPayment.reference}`,
          campaignId: campaign._id, advertiserUserId: campaign.advertiserUserId ?? null,
          amountSubunit: Math.round(manualPayment.amount * 100), currency: "GHS",
          type: "campaign_payment_confirmed_manually", status: "manually_verified",
          evidenceReference: manualPayment.evidenceReference, confirmedBy: admin._id, verifiedAt: now, createdAt: now
        }, { session });
      }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, action: auditAction, targetId: campaign._id,
        note, previousStatus: campaign.status, nextStatus, billingStatus: extraSet.billingStatus ?? campaign.billingStatus, createdAt: now
      }, { session });
      outcome = { ok: true, status: nextStatus };
    });
  } finally {
    await session.endSession();
  }
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.error === "Campaign not found." ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  if (action === "confirm_manual_payment") await recordBusinessEvent(db, "payment_confirmation", `payment_confirmation:${id}`, { method: "manual_evidence", campaignId: id });
  try {
    const changedCampaign = await db.collection("advertising_campaigns").findOne({ _id: new ObjectId(id) }, { projection: { advertiserUserId: 1, name: 1, status: 1, updatedAt: 1, reviewNote: 1 } });
    if (changedCampaign?.advertiserUserId instanceof ObjectId) {
      const ownerExists = await db.collection("users").findOne({ _id: changedCampaign.advertiserUserId }, { projection: { _id: 1 } });
      if (ownerExists) {
        const changedAt = changedCampaign.updatedAt instanceof Date ? changedCampaign.updatedAt.getTime() : Date.now();
        const notificationKey = `business-campaign-status:${changedCampaign._id.toString()}:${changedAt}`;
        const statusText = String(changedCampaign.status || outcome.status || "updated").replaceAll("_", " ");
        const reviewNote = typeof changedCampaign.reviewNote === "string" ? changedCampaign.reviewNote.trim().slice(0, 300) : "";
        await db.collection("notifications").updateOne(
          { key: notificationKey },
          { $setOnInsert: { key: notificationKey, recipientId: changedCampaign.advertiserUserId, type: "business_update", businessId: null, campaignId: changedCampaign._id.toString(), event: `advertising_campaign_${String(outcome.status || "updated")}`, title: "Advertisement status updated", message: `${String(changedCampaign.name || "Your advertisement")} status is now ${statusText}.${reviewNote ? ` Review note: ${reviewNote}` : ""} Open your Business Account to review the next steps.`, metadata: { href: "/advertise" }, read: false, createdAt: new Date() } },
          { upsert: true }
        );
      }
    }
  } catch {
    // Campaign state and audit records are authoritative; notifications are best-effort.
  }
  return NextResponse.json({ ok: true, status: outcome.status }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const admin = await requireRecentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const body = parsed.value;
  if (body.action === "create_campaign") {
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    const objective = typeof body.objective === "string" ? body.objective.trim().slice(0, 80) : "";
    const placement = typeof body.placement === "string" ? body.placement : "";
    const creativeText = typeof body.creativeText === "string" ? body.creativeText.trim().slice(0, 180) : "";
    const creativeUrl = typeof body.creativeUrl === "string" ? body.creativeUrl.trim() : "";
    const destinationUrl = typeof body.destinationUrl === "string" ? body.destinationUrl.trim() : "";
    const startAt = typeof body.startAt === "string" ? new Date(body.startAt) : new Date("invalid");
    const endAt = typeof body.endAt === "string" ? new Date(body.endAt) : new Date("invalid");
    const budget = Number(body.budget ?? 0);
    const placements = ["top_strip", "homepage_spotlight", "sponsored_search", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "wholesale_spotlight"];
    if (!name || !objective || !placements.includes(placement) || Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt || endAt <= new Date() || !Number.isFinite(budget) || budget < 0) {
      return NextResponse.json({ error: "Provide a campaign name, objective, valid placement, future end date, start/end dates and non-negative price." }, { status: 400 });
    }
    let storedCreativeUrl = "";
    if (placement === "top_strip") {
      if (!creativeText || creativeUrl) return NextResponse.json({ error: "Top carousel campaigns require text only and no image URL." }, { status: 400 });
    } else {
      const configured = process.env.R2_PUBLIC_URL;
      try {
        const base = new URL(configured || "");
        const candidate = new URL(creativeUrl);
        if (base.protocol !== "https:" || candidate.protocol !== "https:" || candidate.origin !== base.origin || candidate.search || candidate.hash || !candidate.pathname.startsWith(base.pathname.replace(/\/+$/, "") + "/campaigns/") || !/\.(?:webp|jpg|gif)$/i.test(candidate.pathname)) throw new Error("invalid creative");
        storedCreativeUrl = candidate.toString();
      } catch {
        return NextResponse.json({ error: "For image placements, use a secure campaign image already stored in Kejetia Market's configured R2 bucket." }, { status: 415 });
      }
    }
    const now = new Date();
    const db = await getDatabase();
    const cta = await resolveCampaignCta(db, body.ctaType !== undefined ? { ctaType: body.ctaType, ctaTarget: body.ctaTarget } : { ctaType: "website", ctaTarget: destinationUrl }, null);
    if (!cta.ok) return NextResponse.json({ error: cta.error }, { status: 400 });
    const safeDestination = cta.destinationUrl;
    const client = await getMongoClient();
    const session = client.startSession();
    const createdId = new ObjectId();
    try {
      await session.withTransaction(async () => {
        await db.collection("advertising_campaigns").insertOne({
          _id: createdId, name, businessName: "Kejetia Market Platform", objective, placement, creativeUrl: storedCreativeUrl, creativeText,
          destinationUrl: safeDestination, ctaType: cta.ctaType, ctaTarget: cta.ctaTarget, startAt, endAt, budget: Math.round(budget * 100) / 100, currency: "GHS",
          advertiserUserId: admin._id, createdBySuperAdmin: admin._id, status: "pending_review", billingStatus: "not_configured",
          pricingApprovedAt: null, pricingApprovedBy: null, createdAt: now, updatedAt: now
        }, { session });
        await db.collection("admin_audit_log").insertOne({ actorId: admin._id, action: "advertising_campaign_created_by_super_admin", targetId: createdId, note: "Super Admin created a campaign draft", createdAt: now }, { session });
      });
    } finally { await session.endSession(); }
    return NextResponse.json({ ok: true, id: createdId.toString(), status: "pending_review", message: "Campaign draft created and audited. Review and publish it when ready." }, { status: 201, headers: { "Cache-Control": "no-store" } });
  }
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
