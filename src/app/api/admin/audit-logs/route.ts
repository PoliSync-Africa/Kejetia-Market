import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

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
  const q = (params.get("q") || "").trim().slice(0, 100);
  const action = (params.get("action") || "").trim().slice(0, 100);
  const actorId = (params.get("actorId") || "").trim().slice(0, 100);
  const targetType = (params.get("targetType") || "").trim().slice(0, 80);
  const fromValue = (params.get("from") || "").trim();
  const toValue = (params.get("to") || "").trim();
  const exportCsv = params.get("format") === "csv";
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400 });
  }
  const parseDate = (value: string, endOfDay = false) => {
    if (!value) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(Number.NaN);
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return new Date(Number.NaN);
    if (endOfDay) parsed.setUTCDate(parsed.getUTCDate() + 1);
    return parsed;
  };
  const fromDate = parseDate(fromValue);
  const toDate = parseDate(toValue, true);
  if ((fromValue && (!fromDate || Number.isNaN(fromDate.getTime()))) || (toValue && (!toDate || Number.isNaN(toDate.getTime()))) || (fromDate && toDate && fromDate >= toDate)) {
    return NextResponse.json({ error: "Provide valid dates with the start date on or before the end date." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (actorId && !ObjectId.isValid(actorId)) return NextResponse.json({ error: "Actor ID must be a valid record ID." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const filter: Record<string, unknown> = {};
  if (action) filter.action = action;
  if (targetType) filter.targetType = targetType;
  if (actorId) filter.actorId = { $in: [new ObjectId(actorId), actorId] };
  if (fromDate || toDate) filter.createdAt = { ...(fromDate ? { $gte: fromDate } : {}), ...(toDate ? { $lt: toDate } : {}) };
  if (q) {
    const expression = new RegExp(escapeRegex(q), "i");
    const conditions: Record<string, unknown>[] = [{ action: expression }, { targetType: expression }, { reason: expression }];
    if (ObjectId.isValid(q)) conditions.push({ targetId: new ObjectId(q) }, { actorId: new ObjectId(q) });
    filter.$or = conditions;
  }
  const db = await getDatabase();
  const [totalItems, rows, actions] = await Promise.all([
    db.collection("admin_audit_log").countDocuments(filter),
    db.collection("admin_audit_log").find(filter, { projection: { actorId: 1, actorType: 1, action: 1, targetType: 1, targetId: 1, reason: 1, previousStatus: 1, nextStatus: 1, permissions: 1, createdAt: 1 } }).sort({ createdAt: -1, _id: -1 }).skip(exportCsv ? 0 : (page - 1) * pageSize).limit(exportCsv ? 5000 : pageSize).toArray(),
    db.collection("admin_audit_log").distinct("action")
  ]);

  // Keep access telemetry separate from the audit log being inspected to avoid
  // recursively adding viewer/export events to the same result set.
  try {
    await db.collection("admin_audit_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: exportCsv
        ? totalItems > 5000 ? "admin_audit_log_export_rejected_limit" : "admin_audit_log_exported"
        : "admin_audit_log_viewed",
      targetType: "admin_audit_log",
      format: exportCsv ? "csv" : "json",
      filtersApplied: {
        action: Boolean(action),
        actorId: Boolean(actorId),
        targetType: Boolean(targetType),
        dateRange: Boolean(fromDate || toDate),
        query: Boolean(q)
      },
      page: exportCsv ? null : page,
      pageSize: exportCsv ? null : pageSize,
      resultCount: exportCsv && totalItems > 5000 ? totalItems : rows.length,
      outcome: exportCsv && totalItems > 5000 ? "rejected_limit" : "success",
      createdAt: new Date()
    });
  } catch {
    // Fail closed: privileged audit records are not disclosed when the access
    // itself cannot be recorded. No raw query values are stored in telemetry.
    return NextResponse.json(
      { error: "Audit logging is temporarily unavailable; no audit-log data was returned." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (exportCsv && totalItems > 5000) {
    return NextResponse.json({ error: "CSV export is limited to 5,000 records. Narrow the date range or add filters and try again." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }

  if (exportCsv) {
    const csvCell = (value: unknown) => {
      const raw = String(value ?? "");
      const safe = /^[\t\r ]*[=+\-@]/.test(raw) ? `\u0027${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvRows = [
      ["Timestamp", "Actor type", "Actor ID suffix", "Action", "Target type", "Target ID suffix", "Previous status", "Next status"],
      ...rows.map((row) => [
        row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? ""),
        typeof row.actorType === "string" ? row.actorType : "privileged actor",
        String(row.actorId instanceof ObjectId ? row.actorId.toString() : row.actorId ?? "").slice(-10),
        typeof row.action === "string" ? row.action : "unknown",
        typeof row.targetType === "string" ? row.targetType : "record",
        String(row.targetId instanceof ObjectId ? row.targetId.toString() : row.targetId ?? "").slice(-10),
        typeof row.previousStatus === "string" ? row.previousStatus : "",
        typeof row.nextStatus === "string" ? row.nextStatus : ""
      ])
    ].map((row) => row.map(csvCell).join(",")).join("\r\n");
    return new Response(csvRows, { status: 200, headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=kejetia-audit-log.csv",
      "Cache-Control": "no-store",
    } });
  }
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
