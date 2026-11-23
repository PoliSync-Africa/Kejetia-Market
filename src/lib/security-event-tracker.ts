import { createHash, createHmac } from "node:crypto";
import type { Db } from "mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";

export type SecurityEventSeverity = "info" | "medium" | "high" | "critical";
type SecurityEventInput = {
  type: string;
  severity: SecurityEventSeverity;
  request: Request;
  actorIdentifier?: string;
  route?: string;
  httpStatus?: number;
  details?: Record<string, string | number | boolean | null>;
  dedupeWindowMs?: number;
};

let securityEventIndexesPromise: Promise<void> | null = null;

async function ensureSecurityEventIndexes(db: Db) {
  if (!securityEventIndexesPromise) {
    securityEventIndexesPromise = db.collection("security_events").createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 90 * 24 * 60 * 60, name: "ttl_security_events_90_days" }
    ).then(() => db.collection("security_events").createIndex(
      { dedupeKey: 1 },
      { unique: true, sparse: true, name: "uniq_security_event_dedupe_key" }
    )).then(() => undefined).catch(error => {
      securityEventIndexesPromise = null;
      throw error;
    });
  }
  await securityEventIndexesPromise;
}

function fingerprint(value: string | null | undefined): string | null {
  if (!value) return null;
  // HMAC prevents easy offline guessing of common IPs or email addresses.
  const key = process.env.SECURITY_EVENT_HASH_SECRET || process.env.MONGODB_URI;
  if (!key) return null;
  return createHmac("sha256", key).update(value.trim().toLowerCase()).digest("hex");
}

export async function recordSecurityEvent(
  db: Db,
  input: SecurityEventInput
): Promise<void> {
  try {
    await ensureSecurityEventIndexes(db);
    const ip = getTrustedClientIp(input.request);
    const route = (input.route || new URL(input.request.url).pathname).slice(0, 160);
    const safeDetails: Record<string, string | number | boolean | null> = {};
    for (const [key, value] of Object.entries(input.details || {}).slice(0, 8)) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) continue;
      if (typeof value === "string") safeDetails[key] = value.slice(0, 100);
      else if (typeof value === "number" && Number.isFinite(value)) safeDetails[key] = value;
      else if (typeof value === "boolean" || value === null) safeDetails[key] = value;
    }
    const type = input.type.slice(0, 80);
    const ipFingerprint = fingerprint(ip);
    const actorFingerprint = fingerprint(input.actorIdentifier);
    const dedupeWindowMs = typeof input.dedupeWindowMs === "number" && Number.isFinite(input.dedupeWindowMs)
      ? Math.min(Math.max(Math.trunc(input.dedupeWindowMs), 1_000), 24 * 60 * 60 * 1000)
      : 0;
    // A unique sparse index on security_events.dedupeKey makes writes atomic
    // and avoids a separate reservation collection. Ordinary events have no
    // dedupeKey and remain individually recorded.
    // For network throttling, deduplicate by network and route regardless of
    // the attacker-supplied email/identifier. Other lockout incidents retain
    // actor correlation as well as network correlation.
    const isNetworkThrottle = type === "super_admin.rate_limited" ||
      (type === "auth.rate_limited" && input.details?.networkLimitExceeded === true);
    const dedupeActor = isNetworkThrottle ? "network-window" : (actorFingerprint || "no-actor");
    const dedupeKey = dedupeWindowMs > 0
      ? createHash("sha256").update([type, route, ipFingerprint || "no-ip", dedupeActor, Math.floor(Date.now() / dedupeWindowMs)].join(":")).digest("hex")
      : null;
    try {
      await db.collection("security_events").insertOne({
        ...(dedupeKey ? { dedupeKey } : {}),
        type,
        severity: input.severity,
        route,
        method: input.request.method.slice(0, 12),
        httpStatus: input.httpStatus ?? null,
        ipFingerprint,
        actorFingerprint,
        details: safeDetails,
        createdAt: new Date()
      });
    } catch (error) {
      if (dedupeKey && error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === 11000) return;
      throw error;
    }
  } catch {
    // Telemetry is best-effort and must never turn a login attempt into an outage.
  }
}
