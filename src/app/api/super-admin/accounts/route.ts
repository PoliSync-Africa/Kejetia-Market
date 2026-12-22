import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { LIVE_AD_STATUSES } from "@/lib/advertising-rules.mjs";

export const dynamic = "force-dynamic";
const PAGE_SIZE_DEFAULT = 25;
const PAGE_SIZE_MAX = 100;
const NO_STORE = { "Cache-Control": "no-store" };

type AccountAction = "suspend" | "reactivate" | "warn" | "freeze_ads" | "unfreeze_ads";

function safeText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function statusFilter(status: string) {
  if (status === "active") return { disabledAt: { $exists: false }, "accountGovernance.status": { $ne: "suspended" }, deletionRequestedAt: { $exists: false } };
  if (status === "suspended") return { "accountGovernance.status": "suspended" };
  if (status === "disabled") return { disabledAt: { $exists: true }, "accountGovernance.status": { $ne: "suspended" } };
  if (status === "pending_seller") return { role: "seller", sellerStatus: "pending" };
  return {};
}

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });

  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || 1);
  const pageSize = Number(params.get("pageSize") || PAGE_SIZE_DEFAULT);
  const role = params.get("role") || "all";
  const status = params.get("status") || "all";
  const q = safeText(params.get("q"), 100);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400, headers: NO_STORE });
  }
  if (!["all", "buyer", "seller", "business", "staff", "super_admin"].includes(role) || !["all", "active", "suspended", "disabled", "pending_seller"].includes(status)) {
    return NextResponse.json({ error: "Invalid account filter." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  // Record directory access before querying personal account records. Do not
  // persist the raw search term; store only whether a query was supplied.
  try {
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "super_admin_account_directory_viewed",
      targetType: "marketplace_account_directory",
      roleFilter: role,
      statusFilter: status,
      page,
      pageSize,
      hasSearchQuery: Boolean(q),
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json(
      { error: "Account records are unavailable because access could not be recorded." },
      { status: 503, headers: NO_STORE }
    );
  }
  const users = db.collection("users");
  const baseFilter: Record<string, unknown> = {};
  if (role === "buyer") {
    baseFilter.role = "buyer";
    baseFilter.advertiserAccount = { $ne: true };
  } else if (role === "seller") {
    baseFilter.role = "seller";
  } else if (role === "business") {
    baseFilter.advertiserAccount = true;
  } else if (role === "staff") {
    baseFilter.role = { $exists: true, $nin: ["buyer", "seller", "super_admin"] };
    baseFilter.advertiserAccount = { $ne: true };
  } else if (role === "super_admin") {
    baseFilter.role = "super_admin";
  }
  Object.assign(baseFilter, statusFilter(status));
  if (q) {
    const escapedQuery = q.replace(/[.*+?^$\u007b\u007d()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escapedQuery, "i");
    const searchConditions: Record<string, unknown>[] = [
      { firstName: expression }, { surname: expression }, { email: expression }, { phone: expression }
    ];
    if (ObjectId.isValid(q)) searchConditions.push({ _id: new ObjectId(q) });
    baseFilter.$or = searchConditions;
  }

  const [
    totalSellers, activeSellers, suspendedSellers,
    totalBuyers, activeBuyers,
    totalBusinessAccounts, activeBusinessAccounts,
    totalUsers, totalItems, rows
  ] = await Promise.all([
    users.countDocuments({ role: "seller" }),
    users.countDocuments({ role: "seller", disabledAt: { $exists: false }, "accountGovernance.status": { $ne: "suspended" }, deletionRequestedAt: { $exists: false } }),
    users.countDocuments({ role: "seller", "accountGovernance.status": "suspended" }),
    users.countDocuments({ role: "buyer", advertiserAccount: { $ne: true } }),
    users.countDocuments({ role: "buyer", advertiserAccount: { $ne: true }, disabledAt: { $exists: false }, deletionRequestedAt: { $exists: false } }),
    users.countDocuments({ advertiserAccount: true }),
    users.countDocuments({ advertiserAccount: true, disabledAt: { $exists: false }, deletionRequestedAt: { $exists: false } }),
    users.countDocuments({ role: { $in: ["buyer", "seller"] } }),
    users.countDocuments(baseFilter),
    users.find(baseFilter, { projection: { firstName: 1, surname: 1, email: 1, phone: 1, role: 1, sellerStatus: 1, advertiserAccount: 1, disabledAt: 1, disabledByAccountDeletion: 1, deletionRequestedAt: 1, createdAt: 1, accountGovernance: 1, adsFrozen: 1 } })
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray()
  ]);

  const sanctions = rows.length ? await db.collection("account_sanctions").find(
    { targetId: { $in: rows.map(row => row._id) } },
    { projection: { targetId: 1, targetRole: 1, action: 1, reason: 1, status: 1, actorType: 1, createdAt: 1, nextStatus: 1 } }
  ).sort({ createdAt: -1, _id: -1 }).limit(100).toArray() : [];

  return NextResponse.json({
    summary: {
      totalSellers, activeSellers, suspendedSellers,
      totalBuyers, activeBuyers,
      totalBusinessAccounts, activeBusinessAccounts,
      totalMarketplaceAccounts: totalUsers,
      guests: { count: null, trackingAvailable: false, note: "Guest visits are not currently recorded as unique sessions, so a reliable guest total is unavailable." }
    },
    sanctions: sanctions.map(item => ({
      id: item._id.toString(),
      targetId: item.targetId instanceof ObjectId ? item.targetId.toString() : String(item.targetId || ""),
      targetRole: typeof item.targetRole === "string" ? item.targetRole : "account",
      action: typeof item.action === "string" ? item.action : "unknown",
      reason: typeof item.reason === "string" ? item.reason : "",
      status: typeof item.status === "string" ? item.status : "recorded",
      actorType: typeof item.actorType === "string" ? item.actorType : "privileged actor",
      nextStatus: typeof item.nextStatus === "string" ? item.nextStatus : null,
      createdAt: item.createdAt ?? null
    })),
    accounts: rows.map(row => ({
      id: row._id.toString(),
      firstName: typeof row.firstName === "string" ? row.firstName : "",
      surname: typeof row.surname === "string" ? row.surname : "",
      email: typeof row.email === "string" ? row.email : null,
      phone: typeof row.phone === "string" ? row.phone : null,
      role: row.advertiserAccount === true ? "business" : row.role,
      canGovern: row.role === "buyer" || row.role === "seller",
      sellerStatus: typeof row.sellerStatus === "string" ? row.sellerStatus : null,
      status: row.accountGovernance?.status === "suspended" ? "suspended" : row.disabledAt ? "disabled" : row.deletionRequestedAt ? "deletion_requested" : "active",
      adsFrozen: Boolean(row.adsFrozen),
      protectedAccount: Boolean(row.disabledByAccountDeletion || row.deletionRequestedAt),
      createdAt: row.createdAt ?? null,
      sanctionReason: typeof row.accountGovernance?.reason === "string" ? row.accountGovernance.reason : null
    })),
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) }
  }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: NO_STORE });

  const id = safeText(parsed.value.id, 80);
  const action = safeText(parsed.value.action, 30) as AccountAction;
  const reason = safeText(parsed.value.reason, 300);
  if (!ObjectId.isValid(id) || !["suspend", "reactivate", "warn", "freeze_ads", "unfreeze_ads"].includes(action)) {
    return NextResponse.json({ error: "A valid account ID and supported disciplinary action are required." }, { status: 400, headers: NO_STORE });
  }
  if (reason.length < 10) return NextResponse.json({ error: "Provide a clear reason of at least 10 characters." }, { status: 400, headers: NO_STORE });

  const client = await getMongoClient();
  const db = await getDatabase();
  const targetId = new ObjectId(id);
  const now = new Date();
  const session = client.startSession();
  const outcomeState: { value: "updated" | "not_found" | "conflict" | "protected" } = { value: "conflict" };
  try {
    await session.withTransaction(async () => {
      outcomeState.value = "conflict";
      const users = db.collection("users");
      const target = await users.findOne(
        { _id: targetId, role: { $in: ["buyer", "seller"] } },
        { session, projection: { role: 1, sellerStatus: 1, disabledAt: 1, disabledByAccountDeletion: 1, deletionRequestedAt: 1, accountGovernance: 1, advertiserAccount: 1, adsFrozen: 1 } }
      );
      if (!target) { outcomeState.value = "not_found"; return; }
      if (target.disabledByAccountDeletion || target.deletionRequestedAt) { outcomeState.value = "protected"; return; }

      const previousStatus = target.accountGovernance?.status === "suspended" ? "suspended" : target.disabledAt ? "disabled" : "active";
      if (action === "suspend" && previousStatus === "suspended") { outcomeState.value = "conflict"; return; }
      if (action === "reactivate" && target.accountGovernance?.status !== "suspended" && !target.disabledAt) { outcomeState.value = "conflict"; return; }

      const previousSellerStatus = typeof target.sellerStatus === "string" ? target.sellerStatus : null;
      if (action === "freeze_ads" || action === "unfreeze_ads") {
        // Advertising only: the account keeps buying, selling and messaging.
        const freezing = action === "freeze_ads";
        if (freezing === Boolean(target.adsFrozen)) { outcomeState.value = "conflict"; return; }
        const result = await users.updateOne(
          { _id: targetId, adsFrozen: { $exists: !freezing } },
          freezing ? { $set: { adsFrozen: { at: now, reason, actorId: admin._id }, updatedAt: now } } : { $unset: { adsFrozen: "" }, $set: { updatedAt: now } },
          { session }
        );
        if (result.modifiedCount !== 1) { outcomeState.value = "conflict"; return; }
        const campaigns = db.collection("advertising_campaigns");
        if (freezing) {
          // Running promotions stop showing; their previous status is kept for the unfreeze.
          await campaigns.updateMany(
            { advertiserUserId: targetId, status: { $in: [...LIVE_AD_STATUSES] } },
            [{ $set: { statusBeforeFreeze: "$status", status: "paused", updatedAt: now } }],
            { session }
          );
        } else {
          await campaigns.updateMany(
            { advertiserUserId: targetId, status: "paused", statusBeforeFreeze: { $exists: true } },
            [{ $set: { status: "$statusBeforeFreeze", updatedAt: now } }, { $unset: "statusBeforeFreeze" }],
            { session }
          );
        }
        await db.collection("account_sanctions").insertOne({
          targetId, targetRole: target.advertiserAccount === true ? "business" : target.role,
          action, reason, status: freezing ? "active" : "lifted", actorId: admin._id,
          actorType: "super_admin", previousStatus, nextStatus: previousStatus, createdAt: now
        }, { session });
        await db.collection("admin_audit_log").insertOne({
          actorId: admin._id, actorType: "super_admin", action: freezing ? "account_advertising_frozen" : "account_advertising_unfrozen",
          targetType: "marketplace_account", targetId, reason, previousStatus, nextStatus: previousStatus, createdAt: now
        }, { session });
        outcomeState.value = "updated";
        return;
      }
      if (action === "warn") {
        await db.collection("account_sanctions").insertOne({
          targetId, targetRole: target.advertiserAccount === true ? "business" : target.role,
          action: "warn", reason, status: "recorded", actorId: admin._id,
          actorType: "super_admin", createdAt: now
        }, { session });
        await db.collection("admin_audit_log").insertOne({
          actorId: admin._id, actorType: "super_admin", action: "account_warning_recorded",
          targetType: "marketplace_account", targetId, reason,
          previousStatus, nextStatus: previousStatus, createdAt: now
        }, { session });
        outcomeState.value = "updated";
        return;
      }

      if (action === "suspend") {
        const result = await users.updateOne(
          { _id: targetId, role: { $in: ["buyer", "seller"] }, disabledByAccountDeletion: { $ne: true }, deletionRequestedAt: { $exists: false }, "accountGovernance.status": { $ne: "suspended" } },
          { $set: {
            disabledAt: now,
            accountGovernance: { status: "suspended", reason, actorId: admin._id, suspendedAt: now, previousSellerStatus },
            updatedAt: now,
            ...(target.role === "seller" ? { sellerStatus: "suspended" } : {})
          } },
          { session }
        );
        if (result.modifiedCount !== 1) { outcomeState.value = "conflict"; return; }
        await db.collection("sessions").deleteMany({ userId: targetId }, { session });
      } else {
        const wasGovernanceSuspended = target.accountGovernance?.status === "suspended";
        const result = await users.updateOne(
          {
            _id: targetId,
            role: { $in: ["buyer", "seller"] },
            disabledByAccountDeletion: { $ne: true },
            deletionRequestedAt: { $exists: false },
            ...(wasGovernanceSuspended ? { "accountGovernance.status": "suspended" } : { disabledAt: { $exists: true } })
          },
          {
            $unset: { disabledAt: "", ...(wasGovernanceSuspended ? { accountGovernance: "" } : {}) },
            $set: {
              updatedAt: now,
              ...(target.role === "seller" && wasGovernanceSuspended ? {
                sellerStatus: target.accountGovernance?.previousSellerStatus === "approved" ? "approved" : target.accountGovernance?.previousSellerStatus === "pending" ? "pending" : "not_applied"
              } : {})
            }
          },
          { session }
        );
        if (result.modifiedCount !== 1) { outcomeState.value = "conflict"; return; }
        await db.collection("sessions").deleteMany({ userId: targetId }, { session });
      }

      const nextStatus = action === "suspend" ? "suspended" : "active";
      await db.collection("account_sanctions").insertOne({
        targetId, targetRole: target.advertiserAccount === true ? "business" : target.role,
        action, reason, status: action === "suspend" ? "active" : "lifted",
        actorId: admin._id, actorType: "super_admin", previousStatus, nextStatus, createdAt: now
      }, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: action === "suspend" ? "account_suspended" : "account_reactivated",
        targetType: "marketplace_account", targetId, reason, previousStatus, nextStatus, createdAt: now
      }, { session });
      outcomeState.value = "updated";
    });
  } finally {
    await session.endSession();
  }

  if (outcomeState.value === "not_found") return NextResponse.json({ error: "Marketplace account not found." }, { status: 404, headers: NO_STORE });
  if (outcomeState.value === "protected") return NextResponse.json({ error: "Accounts with a pending or completed deletion request cannot be changed here." }, { status: 409, headers: NO_STORE });
  if (outcomeState.value !== "updated") return NextResponse.json({ error: "The account status changed or the requested action is not valid for its current state. Refresh and try again." }, { status: 409, headers: NO_STORE });
  if (action === "warn" || action === "freeze_ads" || action === "unfreeze_ads") {
    // Tell the account holder in the app. Suspended accounts cannot sign in, so they get no in-app notice.
    try {
      const key = `account-sanction:${id}:${action}:${now.getTime()}`;
      const title = action === "warn" ? "Warning from Kejetia Online Mall" : action === "freeze_ads" ? "Advertising paused on your account" : "Advertising restored on your account";
      await db.collection("notifications").updateOne(
        { key },
        { $setOnInsert: { key, recipientId: targetId, type: "account_update", event: `account_${action}`, title, message: reason, metadata: { href: "/account/complaints" }, read: false, createdAt: now } },
        { upsert: true }
      );
    } catch {
      // The sanction and audit records are saved; the notice is best-effort.
    }
  }
  return NextResponse.json({ ok: true, action, message: action === "freeze_ads" ? "Advertising frozen: running promotions paused and new promotions and payments blocked." : action === "unfreeze_ads" ? "Advertising restored and paused promotions resumed." : action === "warn" ? "Warning recorded and sent to the account." : action === "suspend" ? "Account suspended and existing sessions revoked." : "Account reactivated." }, { headers: NO_STORE });
}
