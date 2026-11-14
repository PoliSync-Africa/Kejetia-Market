import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getCurrentAdminPanelViewer } from "@/lib/admin-panel-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^\u0024{}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
const viewer = await getCurrentAdminPanelViewer("products:read");
  if (!viewer) return NextResponse.json({ error: "This account is not authorized to view this panel." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (viewer.kind === "mfa-required") return NextResponse.json({ error: "Recent MFA verification is required. Verify again to continue.", code: "MFA_STEP_UP_REQUIRED" }, { status: 403, headers: { "Cache-Control": "no-store" } });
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
    accessLevel: viewer.kind,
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
  if (!ObjectId.isValid(id) || !["active", "suspended"].includes(status) || reason.length < 8) {
    return NextResponse.json({ error: "A valid product ID, active/suspended status and a reason of at least 8 characters are required." }, { status: 400 });
  }
  const client = await getMongoClient();
  const db = await getDatabase();
  const targetId = new ObjectId(id);
  const now = new Date();
  const session = client.startSession();
  let outcome: "updated" | "not_found" | "conflict" = "conflict";
  try {
    await session.withTransaction(async () => {
      const current = await db.collection("products").findOne({ _id: targetId }, { session, projection: { status: 1 } });
      if (!current) { outcome = "not_found"; return; }
      if (current.status !== "active" && current.status !== "suspended") { outcome = "conflict"; return; }
      if (current.status === status) { outcome = "conflict"; return; }
      const update = await db.collection("products").updateOne({ _id: targetId, status: current.status }, { $set: { status, updatedAt: now, moderationUpdatedAt: now, moderationUpdatedBy: admin._id, moderationReason: reason } }, { session });
      if (update.modifiedCount !== 1) { outcome = "conflict"; return; }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: status === "suspended" ? "product_suspended" : "product_restored",
        targetType: "product", targetId, reason, previousStatus: current.status, nextStatus: status, createdAt: now
      }, { session });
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
