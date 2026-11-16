import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const WINDOW_DAYS = 30;
const MAX_EVENTS = 500;
const DEFAULT_PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 250;

type SecurityEvent = {
  _id: { toString(): string };
  type?: string;
  severity?: string;
  route?: string;
  method?: string;
  httpStatus?: number | null;
  ipFingerprint?: string | null;
  actorFingerprint?: string | null;
  details?: Record<string, unknown>;
  createdAt?: Date | string;
};

function validDate(value: unknown): Date | null {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}
function shortFingerprint(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/i.test(value)) return "unavailable";
  return value.slice(0, 8);
}
function safeDetails(value: unknown): Record<string, string | number | boolean | null> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const output: Record<string, string | number | boolean | null> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 8)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) continue;
    if (typeof item === "string") output[key] = item.slice(0, 100);
    else if (typeof item === "number" && Number.isFinite(item)) output[key] = item;
    else if (typeof item === "boolean" || item === null) output[key] = item;
  }
  return output;
}

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });

  const params = new URL(request.url).searchParams;
  const pageRaw = params.get("page") || "1";
  const pageSizeRaw = params.get("pageSize") || String(DEFAULT_PAGE_SIZE);
  const requestedPage = /^\\d{1,6}$/.test(pageRaw) ? Number(pageRaw) : 0;
  const requestedPageSize = /^\\d{1,3}$/.test(pageSizeRaw) ? Number(pageSizeRaw) : 0;
  const pageSize = requestedPageSize >= 1 && requestedPageSize <= MAX_PAGE_SIZE ? requestedPageSize : 0;
  const requestedType = (params.get("type") || "").trim();
  const severity = (params.get("severity") || "").trim().toLowerCase();
  const search = (params.get("search") || "").trim();
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1 || !pageSize ||
      (requestedType && !/^[a-zA-Z0-9_.-]{1,80}$/.test(requestedType)) ||
      (severity && !["info", "medium", "high", "critical"].includes(severity)) ||
      search.length > 80) {
    return NextResponse.json({ error: "Invalid page, page size, type, severity or search filter." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const from = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const eventFilter: Record<string, unknown> = { createdAt: { $gte: from } };
  if (requestedType) eventFilter.type = requestedType;
  if (severity) eventFilter.severity = severity;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });

  const db = await getDatabase();
  const from = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [events, privilegedActions, totalEvents, criticalEvents, highEvents, rateLimitedEvents, failedLoginEvents] = await Promise.all([
    db.collection<SecurityEvent>("security_events").find(
      { createdAt: { $gte: from } },
      { projection: { type: 1, severity: 1, route: 1, method: 1, httpStatus: 1, ipFingerprint: 1, actorFingerprint: 1, details: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(MAX_EVENTS).toArray(),");
    eventFilter.$or = [
      { type: { $regex: escaped, $options: "i" } },
      { route: { $regex: escaped, $options: "i" } },
      { method: { $regex: escaped, $options: "i" } },
      { ipFingerprint: { $regex: escaped, $options: "i" } },
      { actorFingerprint: { $regex: escaped, $options: "i" } }
    ];
  }
  const eventSkip = (requestedPage - 1) * pageSize;
  if (!Number.isSafeInteger(eventSkip) || eventSkip > 1_000_000) {
    return NextResponse.json({ error: "Requested page is too large." }, { status: 400, headers: NO_STORE });
  }
  const totalMatchingEventsPromise = db.collection("security_events").countDocuments(eventFilter);
  const [events, privilegedActions, totalEvents, totalMatchingEvents, criticalEvents, highEvents, rateLimitedEvents, failedLoginEvents, lockedAccountEvents] = await Promise.all([
    db.collection<SecurityEvent>("security_events").find(
      eventFilter,
      { projection: { type: 1, severity: 1, route: 1, method: 1, httpStatus: 1, ipFingerprint: 1, actorFingerprint: 1, details: 1, createdAt: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).skip(eventSkip).limit(pageSize).toArray(),
    db.collection("admin_audit_log").find(
      { createdAt: { $gte: from } },
      { projection: { action: 1, targetType: 1, createdAt: 1, actorType: 1 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(100).toArray(),
    db.collection("security_events").countDocuments({ createdAt: { $gte: from } }),
    totalMatchingEventsPromise,
    db.collection("security_events").countDocuments({ createdAt: { $gte: from }, severity: "critical" }),
    db.collection("security_events").countDocuments({ createdAt: { $gte: from }, severity: "high" }),
    db.collection("security_events").countDocuments({ createdAt: { $gte: from }, type: { $regex: "rate_limited$" } }),
    db.collection("security_events").countDocuments({ createdAt: { $gte: from }, $or: [{ type: { $regex: "login_failed$" } }, { type: { $regex: "mfa_failed$" } }] }),
    db.collection("security_events").countDocuments({ createdAt: { $gte: from }, type: { $regex: "account_locked$" } })
  ]);

  const normalizedEvents = events.map(event => {
    const severity = ["info", "medium", "high", "critical"].includes(String(event.severity)) ? String(event.severity) : "medium";
    return {
      id: event._id.toString(),
      type: typeof event.type === "string" ? event.type.slice(0, 80) : "security.unknown",
      severity,
      route: typeof event.route === "string" ? event.route.slice(0, 160) : "unknown",
      method: typeof event.method === "string" ? event.method.slice(0, 12) : "unknown",
      httpStatus: typeof event.httpStatus === "number" ? event.httpStatus : null,
      networkRef: shortFingerprint(event.ipFingerprint),
      actorRef: shortFingerprint(event.actorFingerprint),
      details: safeDetails(event.details),
      createdAt: validDate(event.createdAt)?.toISOString() || null
    };
  });
  const bySeverity = {
    critical: normalizedEvents.filter(event => event.severity === "critical").length,
    high: normalizedEvents.filter(event => event.severity === "high").length,
    medium: normalizedEvents.filter(event => event.severity === "medium").length,
    info: normalizedEvents.filter(event => event.severity === "info").length
  };

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    totalEvents,
    returnedEvents: normalizedEvents.length,
    truncated: totalMatchingEvents > requestedPage * pageSize,
    pagination: { page: requestedPage, pageSize, totalMatchingEvents, totalPages: Math.max(1, Math.ceil(totalMatchingEvents / pageSize)) },
    filters: { type: requestedType || null, severity: severity || null, search: search || null },
    summary: { criticalEvents, highEvents, rateLimitedEvents, failedLoginEvents, lockedAccountEvents, privilegedActions: privilegedActions.length },
    bySeverity,
    events: normalizedEvents,
    privilegedActions: privilegedActions.map(event => ({
      action: typeof event.action === "string" ? event.action.slice(0, 100) : "unknown",
      targetType: typeof event.targetType === "string" ? event.targetType.slice(0, 80) : "record",
      actorType: typeof event.actorType === "string" ? event.actorType.slice(0, 60) : "privileged actor",
      createdAt: validDate(event.createdAt)?.toISOString() || null
    })),
    collectionStatus: totalEvents === 0
      ? "No security events are currently stored for this period. New login events are instrumented by this feature; historical events are not reconstructed."
      : "Security events are available for review.",
    safeguards: [
      "Recent-MFA Super Admin access is required.",
      "IP addresses and account identifiers are never returned raw; only short keyed fingerprints are shown.",
      "Passwords, OTPs, cookies, session tokens and request bodies are not recorded.",
      "Events are evidence for investigation, not automatic proof of compromise.",
      "This centre is read-only and does not automatically block accounts or change orders and payouts."
    ]
  }, { headers: NO_STORE });
}
