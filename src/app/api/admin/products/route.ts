import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { vendorTrialWindow } from "@/lib/vendor-subscription-pricing.mjs";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^\u0024{}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || 1);
  const pageSize = Number(params.get("pageSize") || PAGE_SIZE);
  const status = params.get("status") || "all";
  const q = (params.get("q") || "").trim().slice(0, 100);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400 });
  }
  if (!["all", "active", "suspended", "pending_review", "removed"].includes(status)) return NextResponse.json({ error: "Invalid product status filter." }, { status: 400 });
  const filter: Record<string, unknown> = {};
  if (status !== "all") filter.status = status;
  if (q) {
    const expression = new RegExp(escapeRegex(q), "i");
    const conditions: Record<string, unknown>[] = [{ name: expression }, { sku: expression }, { category: expression }, { sellerName: expression }, { storeName: expression }];
    if (ObjectId.isValid(q)) conditions.push({ _id: new ObjectId(q) });
    filter.$or = conditions;
  }
  const db = await getDatabase();
  const [totalItems, products, counts] = await Promise.all([
    db.collection("products").countDocuments(filter),
    db.collection("products").find(filter, { projection: { name: 1, sku: 1, category: 1, price: 1, currency: 1, stock: 1, lowStockThreshold: 1, status: 1, sellerId: 1, sellerName: 1, storeName: 1, updatedAt: 1, createdAt: 1, images: 1, image: 1 } }).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    Promise.all(["active", "suspended", "pending_review", "removed"].map(async key => [key, await db.collection("products").countDocuments({ status: key })] as const))
  ]);
  try {
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "super_admin_product_list_viewed",
      targetType: "product_collection",
      statusFilter: status,
      page,
      pageSize,
      hasSearchQuery: Boolean(q),
      resultCount: products.length,
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Product records are unavailable because access could not be audited." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    items: products.map(product => ({
      id: product._id.toString(),
      name: typeof product.name === "string" ? product.name : "Untitled product",
      sku: typeof product.sku === "string" ? product.sku : "",
      category: typeof product.category === "string" ? product.category : "Uncategorized",
      price: Number.isFinite(Number(product.price)) ? Number(product.price) : null,
      currency: product.currency === "GHS" ? "GHS" : "GHS",
      stock: Number.isSafeInteger(Number(product.stock)) ? Number(product.stock) : 0,
      lowStockThreshold: Number.isSafeInteger(Number(product.lowStockThreshold)) ? Number(product.lowStockThreshold) : 20,
      status: typeof product.status === "string" ? product.status : "unknown",
      sellerName: typeof product.sellerName === "string" ? product.sellerName : "Unknown seller",
      storeName: typeof product.storeName === "string" ? product.storeName : "",
      updatedAt: product.updatedAt ?? product.createdAt ?? null,
      image: typeof product.image === "string" ? product.image : Array.isArray(product.images) && typeof product.images[0] === "string" ? product.images[0] : ""
    })),
    counts: Object.fromEntries(counts),
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) }
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const id = typeof parsed.value.id === "string" ? parsed.value.id : "";
  const status = typeof parsed.value.status === "string" ? parsed.value.status : "";
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 300) : "";
  if (!ObjectId.isValid(id) || !["active", "suspended", "removed"].includes(status) || reason.length < 8) {
    return NextResponse.json({ error: "A valid product ID, an eligible moderation status and a reason of at least 8 characters are required." }, { status: 400 });
  }
  const client = await getMongoClient();
  const db = await getDatabase();
  const targetId = new ObjectId(id);
  const now = new Date();
  const session = client.startSession();
  let outcome: "updated" | "not_found" | "conflict" = "conflict";
  try {
    await session.withTransaction(async () => {
      const current = await db.collection("products").findOne(
        { _id: targetId },
        { session, projection: { status: 1, reviewReturnStatus: 1, sellerId: 1 } }
      );
      if (!current) { outcome = "not_found"; return; }
      const allowedTransitions: Record<string, string[]> = {
        pending_review: ["active", "suspended", "removed"],
        active: ["suspended"],
        suspended: ["active", "removed"],
        removed: []
      };
      if (!allowedTransitions[current.status]?.includes(status)) { outcome = "conflict"; return; }
      // An edited paused listing must remain paused when its new details are approved.
      // New listings and active listings default to active when approved.
      const nextStatus = current.status === "pending_review" && status === "active"
        ? (current.reviewReturnStatus === "paused" ? "paused" : "active")
        : status;
      const set: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: now,
        moderationUpdatedAt: now,
        moderationUpdatedBy: admin._id,
        moderationReason: reason
      };
      const update = await db.collection("products").updateOne(
        { _id: targetId, status: current.status },
        {
          $set: set,
          ...(current.status === "pending_review" && status === "active"
            ? { $unset: { reviewReturnStatus: "" } }
            : {})
        },
        { session }
      );
      if (update.modifiedCount !== 1) { outcome = "conflict"; return; }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin",
        action: current.status === "pending_review" && status === "active" ? "product_listing_approved" : status === "removed" ? "product_listing_rejected" : status === "suspended" ? "product_suspended" : "product_restored",
        targetType: "product", targetId, reason, previousStatus: current.status, nextStatus, createdAt: now
      }, { session });
      // The vendor's 30-day free trial starts at the exact moment their first
      // listing is approved. The guard makes it start once: later approvals,
      // repeated requests and vendors who already had a trial or a paid period
      // never match it.
      if (current.status === "pending_review" && status === "active" && typeof current.sellerId === "string" && ObjectId.isValid(current.sellerId)) {
        const trial = vendorTrialWindow(now);
        const trialStart = await db.collection("seller_profiles").updateOne(
          {
            userId: new ObjectId(current.sellerId), status: "approved",
            "vendorSubscription.status": "pending_first_listing",
            "vendorSubscription.trialStartedAt": { $exists: false },
            "vendorSubscription.currentPeriodEndAt": { $exists: false }
          },
          { $set: {
            "vendorSubscription.status": "trial",
            "vendorSubscription.trialStartedAt": trial.trialStartedAt,
            "vendorSubscription.trialEndsAt": trial.trialEndsAt,
            "vendorSubscription.currentPeriodEndAt": trial.trialEndsAt,
            "vendorSubscription.trialFirstApprovedListingId": targetId,
            "vendorSubscription.updatedAt": now
          } },
          { session }
        );
        if (trialStart.modifiedCount === 1) {
          await db.collection("admin_audit_log").insertOne({
            actorId: admin._id, actorType: "super_admin", action: "vendor_trial_started",
            targetType: "vendor_subscription", targetId: new ObjectId(current.sellerId), firstApprovedListingId: targetId,
            trialStartedAt: trial.trialStartedAt, trialEndsAt: trial.trialEndsAt, createdAt: now
          }, { session });
        }
      }
      outcome = "updated";
    });
  } finally {
    await session.endSession();
  }
  const getOutcome = (): "updated" | "not_found" | "conflict" => outcome;
  const finalOutcome = getOutcome();
  if (finalOutcome === "not_found") return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (finalOutcome !== "updated") return NextResponse.json({ error: "Product status changed or is not eligible for this action. Refresh and review it before retrying." }, { status: 409 });
  return NextResponse.json({ ok: true, id, status }, { headers: { "Cache-Control": "no-store" } });
}
