import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentAdminPanelViewer } from "@/lib/admin-panel-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
function escapeRegex(value: string) {
  return value.replace(/[.*+?^\u0024{}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
const viewer = await getCurrentAdminPanelViewer("audit:read");
  if (!viewer) return NextResponse.json({ error: "Super Admin access with recent MFA or the required staff permission is needed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (viewer.kind === "mfa-required") return NextResponse.json({ error: "Recent MFA verification is required. Verify again to continue.", code: "MFA_STEP_UP_REQUIRED" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || 1);
  const pageSize = Number(params.get("pageSize") || PAGE_SIZE);
  const q = (params.get("q") || "").trim().slice(0, 100);
  const action = (params.get("action") || "").trim().slice(0, 100);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400 });
  }
  const filter: Record<string, unknown> = {};
  if (action) filter.action = action;
  if (q) {
    const expression = new RegExp(escapeRegex(q), "i");
    const conditions: Record<string, unknown>[] = [{ action: expression }, { targetType: expression }, { reason: expression }];
    if (ObjectId.isValid(q)) conditions.push({ targetId: new ObjectId(q) }, { actorId: new ObjectId(q) });
    filter.$or = conditions;
  }
  const db = await getDatabase();
  const [totalItems, rows, actions] = await Promise.all([
    db.collection("admin_audit_log").countDocuments(filter),
    db.collection("admin_audit_log").find(filter, { projection: { actorId: 1, actorType: 1, action: 1, targetType: 1, targetId: 1, reason: 1, previousStatus: 1, nextStatus: 1, permissions: 1, createdAt: 1 } }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    db.collection("admin_audit_log").distinct("action")
  ]);
  return NextResponse.json({
    items: rows.map(row => ({
      id: row._id.toString(),
      actorId: row.actorId instanceof ObjectId ? row.actorId.toString() : typeof row.actorId === "string" ? row.actorId : "unknown",
      actorType: typeof row.actorType === "string" ? row.actorType : "privileged actor",
      action: typeof row.action === "string" ? row.action : "unknown",
      targetType: typeof row.targetType === "string" ? row.targetType : "record",
      targetId: row.targetId instanceof ObjectId ? row.targetId.toString() : typeof row.targetId === "string" ? row.targetId : "",
      reason: typeof row.reason === "string" ? row.reason : "",
      previousStatus: typeof row.previousStatus === "string" ? row.previousStatus : null,
      nextStatus: typeof row.nextStatus === "string" ? row.nextStatus : null,
      permissions: Array.isArray(row.permissions) ? row.permissions.filter((value: unknown): value is string => typeof value === "string").slice(0, 20) : [],
      createdAt: row.createdAt ?? null
    })),
    actions: actions.filter((value): value is string => typeof value === "string").sort().slice(0, 200),
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) }
  }, { headers: { "Cache-Control": "no-store" } });
}
