import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { COMPLAINT_CATEGORIES } from "@/lib/complaints.mjs";
import { USER_ACTIVITY_COVERAGE, USER_ACTIVITY_SOURCES } from "@/lib/super-admin/user-activity-sources";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

type TimelineEvent = {
  at: string;
  kind: string;
  text: string;
  source: string;
  eventId: string;
};

type ActivityCursor = { at: string; id: string };

const iso = (value: unknown) =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : "";

function encodeCursor(cursor: ActivityCursor) {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeCursor(value: string | null): ActivityCursor | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (
      !parsed ||
      typeof parsed.at !== "string" ||
      Number.isNaN(new Date(parsed.at).getTime()) ||
      typeof parsed.id !== "string" ||
      !ObjectId.isValid(parsed.id)
    ) return null;
    return { at: new Date(parsed.at).toISOString(), id: parsed.id };
  } catch {
    return null;
  }
}

function afterCursor(field: string, cursor: ActivityCursor | null) {
  if (!cursor) return null;
  const at = new Date(cursor.at);
  const id = new ObjectId(cursor.id);
  return {
    $or: [
      { [field]: { $lt: at } },
      { [field]: at, _id: { $lt: id } }
    ]
  };
}

function withCursor(filter: Record<string, unknown>, field: string, cursor: ActivityCursor | null) {
  const cursorFilter = afterCursor(field, cursor);
  return cursorFilter ? { $and: [filter, cursorFilter] } : filter;
}

function accountIds(id: ObjectId, idText: string) {
  return [id, idText];
}

/**
 * Platform-wide recorded activity for one account.
 *
 * This endpoint deliberately distinguishes recorded history from missing
 * history. It aggregates only authoritative records that already exist in
 * their source modules; it does not reconstruct browser-only or deleted data.
 */
export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json(
      { error: "Super Admin access with recent MFA is required." },
      { status: 403, headers: NO_STORE }
    );
  }

  const params = new URL(request.url).searchParams;
  const idText = params.get("id") || "";
  const requestedPageSize = Number(params.get("pageSize") || DEFAULT_PAGE_SIZE);
  const cursorText = params.get("cursor");
  const cursor = decodeCursor(cursorText);

  if (!ObjectId.isValid(idText)) {
    return NextResponse.json({ error: "Provide a valid account record ID." }, { status: 400, headers: NO_STORE });
  }
  if (!Number.isSafeInteger(requestedPageSize) || requestedPageSize < 1 || requestedPageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid page size." }, { status: 400, headers: NO_STORE });
  }
  if (cursorText && !cursor) {
    return NextResponse.json({ error: "Invalid activity cursor." }, { status: 400, headers: NO_STORE });
  }

  const id = new ObjectId(idText);
  const db = await getDatabase();
  const now = new Date();

  // Persist the privileged access event before reading account or activity records.
  // Do not retain raw search terms or private filter values in the audit metadata.
  try {
    await db.collection("admin_audit_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "super_admin_account_activity_viewed",
      targetType: "marketplace_account",
      targetId: id,
      createdAt: now,
      metadata: { pageSize: requestedPageSize, cursorUsed: Boolean(cursor) }
    });
  } catch {
    return NextResponse.json(
      { error: "Account activity is unavailable because access could not be recorded." },
      { status: 503, headers: NO_STORE }
    );
  }

  const account = await db.collection("users").findOne(
    { _id: id },
    {
      projection: {
        firstName: 1,
        surname: 1,
        email: 1,
        phone: 1,
        role: 1,
        sellerStatus: 1,
        createdAt: 1,
        disabledAt: 1,
        deletionRequestedAt: 1,
        accountGovernance: 1,
        adsFrozen: 1,
        advertiserAccount: 1
      }
    }
  );

  if (!account) {
    return NextResponse.json({ error: "Account not found." }, { status: 404, headers: NO_STORE });
  }

  const ids = accountIds(id, idText);
  const label = (category: unknown) => COMPLAINT_CATEGORIES[String(category)] || COMPLAINT_CATEGORIES.other;

  const [
    sessions,
    activeSessions,
    listingTotal,
    listingsLive,
    listings,
    campaigns,
    sanctions,
    filed,
    about,
    messages,
    notifications,
    adminEvents,
    privateAccessEvents,
    auditAccessEvents,
    jobDrafts,
    jobApplications,
    jobProfiles,
    jobVacancies,
    jobsPayments,
    cvFiles,
    jobUserEvents,
    jobApplicationAccessEvents
  ] = await Promise.all([
    db.collection("sessions").find(
      withCursor({ userId: id }, "createdAt", cursor),
      { projection: { createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("sessions").countDocuments({ userId: id, expiresAt: { $gt: now } }),

    db.collection("products").countDocuments({ sellerId: idText }),
    db.collection("products").countDocuments({ sellerId: idText, status: "active" }),

    db.collection("products").aggregate([
      { $match: { sellerId: idText } },
      { $addFields: { __activityAt: { $ifNull: ["$updatedAt", "$createdAt"] } } },
      ...(cursor ? [{ $match: { $or: [{ __activityAt: { $lt: new Date(cursor.at) } }, { __activityAt: new Date(cursor.at), _id: { $lt: new ObjectId(cursor.id) } }] } }] : []),
      { $sort: { __activityAt: -1, _id: -1 } },
      { $limit: requestedPageSize + 1 },
      { $project: { name: 1, status: 1, createdAt: 1, updatedAt: 1 } }
    ]).toArray(),

    db.collection("advertising_campaigns").aggregate([
      { $match: { advertiserUserId: id } },
      { $addFields: { __activityAt: { $ifNull: ["$updatedAt", "$createdAt"] } } },
      ...(cursor ? [{ $match: { $or: [{ __activityAt: { $lt: new Date(cursor.at) } }, { __activityAt: new Date(cursor.at), _id: { $lt: new ObjectId(cursor.id) } }] } }] : []),
      { $sort: { __activityAt: -1, _id: -1 } },
      { $limit: requestedPageSize + 1 },
      { $project: { name: 1, placement: 1, status: 1, billingStatus: 1, budget: 1, "payment.reference": 1, createdAt: 1, updatedAt: 1 } }
    ]).toArray(),

    db.collection("account_sanctions").find(
      withCursor({ targetId: id }, "createdAt", cursor),
      { projection: { action: 1, reason: 1, status: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("user_complaints").find(
      withCursor({ reporterId: id }, "createdAt", cursor),
      { projection: { category: 1, status: 1, subject: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("user_complaints").find(
      withCursor({ targetAccountId: id }, "createdAt", cursor),
      { projection: { category: 1, status: 1, description: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("seller_messages").find(
      withCursor({ $or: [{ senderId: { $in: ids } }, { recipientId: { $in: ids } }] }, "createdAt", cursor),
      { projection: { senderId: 1, recipientId: 1, conversationId: 1, text: 1, createdAt: 1, readAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("notifications").find(
      withCursor({ recipientId: { $in: ids } }, "createdAt", cursor),
      { projection: { type: 1, title: 1, message: 1, read: 1, readAt: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("admin_audit_log").find(
      withCursor({ $or: [{ actorId: { $in: ids } }, { targetId: { $in: ids } }] }, "createdAt", cursor),
      { projection: { actorId: 1, action: 1, targetType: 1, targetId: 1, reason: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("admin_private_record_access_log").find(
      withCursor({ $or: [{ actorId: { $in: ids } }, { targetUserId: { $in: ids } }] }, "createdAt", cursor),
      { projection: { actorId: 1, targetUserId: 1, action: 1, recordType: 1, reason: 1, resultCount: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("admin_audit_access_log").find(
      withCursor({ actorId: { $in: ids } }, "createdAt", cursor),
      { projection: { actorId: 1, action: 1, format: 1, outcome: 1, resultCount: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_drafts").find(
      withCursor({ ownerId: id }, "updatedAt", cursor),
      { projection: { type: 1, status: 1, paymentStatus: 1, createdAt: 1, updatedAt: 1 } }
    ).sort({ updatedAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_applications").find(
      withCursor({ $or: [{ applicantId: id }, { vacancyOwnerId: id }] }, "updatedAt", cursor),
      { projection: { status: 1, applicantId: 1, vacancyOwnerId: 1, vacancyId: 1, createdAt: 1, updatedAt: 1, statusHistory: 1 } }
    ).sort({ updatedAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_seeker_profiles").find(
      withCursor({ ownerId: id }, "updatedAt", cursor),
      { projection: { status: 1, paymentStatus: 1, discoverable: 1, expiresAt: 1, createdAt: 1, updatedAt: 1 } }
    ).sort({ updatedAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_vacancies").find(
      withCursor({ ownerId: id }, "updatedAt", cursor),
      { projection: { title: 1, status: 1, paymentStatus: 1, official: 1, expiresAt: 1, createdAt: 1, updatedAt: 1 } }
    ).sort({ updatedAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_careers_payments").find(
      withCursor({ userId: id }, "updatedAt", cursor),
      { projection: { type: 1, status: 1, providerStatus: 1, amountGhs: 1, currency: 1, createdAt: 1, updatedAt: 1 } }
    ).sort({ updatedAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_cv_files").find(
      withCursor({ ownerId: id }, "createdAt", cursor),
      { projection: { status: 1, contentType: 1, size: 1, createdAt: 1, deletedAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_careers_user_events").find(
      withCursor({ userId: id }, "createdAt", cursor),
      { projection: { action: 1, createdAt: 1, profilesUpdated: 1, vacanciesUpdated: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray(),

    db.collection("job_application_access_log").find(
      withCursor({ $or: [{ actorId: id }, { applicantId: id }] }, "createdAt", cursor),
      { projection: { action: 1, actorId: 1, actorType: 1, applicantId: 1, vacancyId: 1, applicationId: 1, resultingStatus: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(requestedPageSize + 1).toArray()
  ]);

  const [promotionTotal, sanctionTotal, complaintsFiledTotal, complaintsAboutTotal, latestSignIn] = await Promise.all([
    db.collection("advertising_campaigns").countDocuments({ advertiserUserId: id }),
    db.collection("account_sanctions").countDocuments({ targetId: id }),
    db.collection("user_complaints").countDocuments({ reporterId: id }),
    db.collection("user_complaints").countDocuments({ targetAccountId: id }),
    db.collection("sessions").findOne({ userId: id }, { projection: { createdAt: 1 }, sort: { createdAt: -1, _id: -1 } })
  ]);

  const timeline: TimelineEvent[] = [];

  if (!cursor && iso(account.createdAt)) {
    timeline.push({
      at: iso(account.createdAt),
      kind: "account",
      text: "Account created",
      source: "account",
      eventId: idText
    });
  }

  for (const item of sessions) {
    timeline.push({ at: iso(item.createdAt), kind: "sign-in", text: "Signed in", source: "sessions", eventId: item._id.toString() });
  }
  for (const item of listings) {
    timeline.push({
      at: iso(item.updatedAt) || iso(item.createdAt),
      kind: "listing",
      text: `Listing “${String(item.name || "Untitled")}” — ${String(item.status || "unknown")}`,
      source: "marketplace_listings",
      eventId: item._id.toString()
    });
  }
  for (const item of campaigns) {
    const reference = typeof item.payment?.reference === "string" && item.payment.reference ? `, payment reference ${item.payment.reference}` : "";
    timeline.push({
      at: iso(item.updatedAt) || iso(item.createdAt),
      kind: "promotion",
      text: `Promotion “${String(item.name || "Untitled")}” — ${String(item.status || "unknown")}, billing ${String(item.billingStatus || "unknown")}${reference}`,
      source: "advertising_campaigns",
      eventId: item._id.toString()
    });
  }
  for (const item of sanctions) {
    timeline.push({
      at: iso(item.createdAt),
      kind: "sanction",
      text: `${String(item.action || "action").replaceAll("_", " ")}: ${String(item.reason || "")}`,
      source: "account_sanctions",
      eventId: item._id.toString()
    });
  }
  for (const item of filed) {
    timeline.push({
      at: iso(item.createdAt),
      kind: "complaint filed",
      text: `${label(item.category)} — ${String(item.status || "submitted").replaceAll("_", " ")}`,
      source: "user_complaints",
      eventId: item._id.toString()
    });
  }
  for (const item of about) {
    timeline.push({
      at: iso(item.createdAt),
      kind: "reported",
      text: `Reported: ${label(item.category)} — ${String(item.status || "submitted").replaceAll("_", " ")}`,
      source: "user_complaints",
      eventId: item._id.toString()
    });
  }
  for (const item of messages) {
    const sentByAccount = String(item.senderId) === idText;
    timeline.push({
      at: iso(item.createdAt),
      kind: sentByAccount ? "message sent" : "message received",
      text: sentByAccount ? "Marketplace message sent" : "Marketplace message received",
      source: "seller_messages",
      eventId: item._id.toString()
    });
  }
  for (const item of notifications) {
    timeline.push({
      at: iso(item.createdAt),
      kind: "notification",
      text: `In-app notification: ${String(item.title || item.type || "Notification")}${item.read === true || item.readAt ? " — read" : " — unread"}`,
      source: "notifications",
      eventId: item._id.toString()
    });
  }
  for (const item of adminEvents) {
    timeline.push({
      at: iso(item.createdAt),
      kind: "administrative event",
      text: `${String(item.action || "administrative action").replaceAll("_", " ")} on ${String(item.targetType || "record")}`,
      source: "admin_audit_log",
      eventId: item._id.toString()
    });
  }

  for (const item of privateAccessEvents) {
    const wasTarget = item.targetUserId instanceof ObjectId && item.targetUserId.equals(id);
    const recordType = String(item.recordType || "private record").replaceAll("_", " ");
    const reason = typeof item.reason === "string" && item.reason ? ` — reason: ${item.reason}` : "";
    const text = wasTarget
      ? `Super Admin accessed private ${recordType} for this account${reason}`
      : `Super Admin accessed private ${recordType} for another account${reason}`;
    timeline.push({
      at: iso(item.createdAt),
      kind: "private-record access",
      text,
      source: "admin_private_record_access_log",
      eventId: item._id.toString()
    });
  }

  for (const item of auditAccessEvents) {
    timeline.push({
      at: iso(item.createdAt),
      kind: "audit-log access",
      text: `${String(item.action || "audit log viewed").replaceAll("_", " ")} (${String(item.format || "json")}, ${String(item.outcome || "recorded")}, ${Number(item.resultCount || 0)} records)`,
      source: "admin_audit_access_log",
      eventId: item._id.toString()
    });
  }

  for (const item of jobDrafts) {
    timeline.push({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "Jobs draft", text: `${String(item.type || "job").replaceAll("_", " ")} draft — ${String(item.status || "draft")} (${String(item.paymentStatus || "unpaid")})`, source: "job_drafts", eventId: item._id.toString() });
  }
  for (const item of jobApplications) {
    const isApplicant = item.applicantId instanceof ObjectId && item.applicantId.equals(id);
    timeline.push({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "Jobs application", text: `${isApplicant ? "Submitted" : "Received"} application — ${String(item.status || "submitted").replaceAll("_", " ")}`, source: "job_applications", eventId: item._id.toString() });
  }
  for (const item of jobProfiles) {
    timeline.push({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "Jobs profile", text: `Job-seeker profile — ${String(item.status || "unknown")}, payment ${String(item.paymentStatus || "unknown")}${item.discoverable === true ? ", discoverable" : ""}`, source: "job_seeker_profiles", eventId: item._id.toString() });
  }
  for (const item of jobVacancies) {
    timeline.push({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "Jobs vacancy", text: `Vacancy “${String(item.title || "Untitled vacancy")}” — ${String(item.status || "unknown")}, payment ${String(item.paymentStatus || "unknown")}${item.official === true ? ", official Kejetia vacancy" : ""}`, source: "job_vacancies", eventId: item._id.toString() });
  }
  for (const item of jobsPayments) {
    timeline.push({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "Jobs payment", text: `${String(item.type || "Jobs & Careers service").replaceAll("_", " ")} payment — ${String(item.status || "unknown")}, ${String(item.currency || "GHS")} ${Number(item.amountGhs || 0).toFixed(2)}${item.providerStatus ? ` (provider: ${String(item.providerStatus)})` : ""}`, source: "job_careers_payments", eventId: item._id.toString() });
  }
  for (const item of cvFiles) {
    timeline.push({ at: iso(item.createdAt), kind: "CV file metadata", text: `Private CV file record — ${String(item.status || "unknown")}${item.deletedAt ? ", deleted" : ""}; file contents are not included in the activity timeline`, source: "job_cv_files", eventId: item._id.toString() });
  }
  for (const item of jobUserEvents) {
    timeline.push({ at: iso(item.createdAt), kind: "Jobs preference", text: `${String(item.action || "Jobs account event").replaceAll("_", " ")}`, source: "job_careers_user_events", eventId: item._id.toString() });
  }
  for (const item of jobApplicationAccessEvents) {
    const wasApplicantTarget = item.applicantId instanceof ObjectId && item.applicantId.equals(id);
    const action = String(item.action || "application access").replaceAll("_", " ");
    timeline.push({
      at: iso(item.createdAt),
      kind: wasApplicantTarget ? "Jobs private CV access" : "Jobs application access",
      text: `${wasApplicantTarget ? "Another account accessed a CV attached to this account" : "Account activity: " + action}${item.resultingStatus ? ` — ${String(item.resultingStatus)}` : ""}`,
      source: "job_application_access_log",
      eventId: item._id.toString()
    });
  }

  const recorded = timeline
    .filter(event => event.at && ObjectId.isValid(event.eventId))
    .sort((a, b) => b.at.localeCompare(a.at) || b.eventId.localeCompare(a.eventId));

  const page = recorded.slice(0, requestedPageSize);
  const last = page[page.length - 1];
  const hasMore = recorded.length > requestedPageSize;
  const nextCursor = hasMore && last
    ? encodeCursor({ at: last.at, id: last.eventId })
    : null;

  const coverage = USER_ACTIVITY_SOURCES.map(source => ({
    id: source.id,
    label: source.label,
    status: source.coverageStatus,
    earliestAvailability: source.earliestAvailability,
    note: source.notes
  }));

  return NextResponse.json({
    account: {
      id: idText,
      name: [account.firstName, account.surname].filter(Boolean).join(" ") || "Unnamed account",
      email: typeof account.email === "string" ? account.email : null,
      phone: typeof account.phone === "string" ? account.phone : null,
      role: account.advertiserAccount === true ? "business" : String(account.role || ""),
      canGovern: account.role === "buyer" || account.role === "seller",
      sellerStatus: typeof account.sellerStatus === "string" ? account.sellerStatus : null,
      status: account.accountGovernance?.status === "suspended" ? "suspended" : account.disabledAt ? "disabled" : account.deletionRequestedAt ? "deletion_requested" : "active",
      adsFrozen: Boolean(account.adsFrozen),
      createdAt: iso(account.createdAt) || null
    },
    totals: {
      activeSessions,
      lastSignIn: iso(latestSignIn?.createdAt) || null,
      listings: listingTotal,
      liveListings: listingsLive,
      promotions: promotionTotal,
      sanctions: sanctionTotal,
      complaintsFiled: complaintsFiledTotal,
      complaintsAbout: complaintsAboutTotal
    },
    timeline: page,
    pagination: {
      pageSize: requestedPageSize,
      nextCursor,
      hasMore
    },
    sourceCoverage: coverage,
    coverageStatus: USER_ACTIVITY_COVERAGE.status,
    earliestAvailableAt: USER_ACTIVITY_COVERAGE.earliestAvailableAt,
    historyUnavailable: USER_ACTIVITY_COVERAGE.historyUnavailable,
    recordedEvents: recorded.length,
    note: recorded.length
      ? "Shows recorded activity from the listed sources. Missing historical events are not reconstructed."
      : "No recorded activity was found in the available sources for this account. This does not prove that no activity occurred.",
    limitations: USER_ACTIVITY_COVERAGE.limitations
  }, { headers: NO_STORE });
}
