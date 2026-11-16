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
    ).then(() => undefined).catch(error => {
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
    // Reserve a single event slot atomically. Only the request that changes
    // eventWritten from false to true may write the security event. The
    // reservation TTL prevents unbounded growth if a process exits mid-write.
    const dedupeKey = dedupeWindowMs > 0
      ? createHash("sha256").update([type, route, ipFingerprint || "no-ip", actorFingerprint || "no-actor", Math.floor(Date.now() / dedupeWindowMs)].join(":")).digest("hex")
      : null;
    let dedupeCollection: ReturnType<Db["collection"]> | null = null;
    if (dedupeKey) {
      dedupeCollection = db.collection("security_event_dedupe");
      await dedupeCollection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ttl_security_event_dedupe" });
      const now = new Date();
      const reservation = await dedupeCollection.updateOne(
        { _id: dedupeKey, eventWritten: { $ne: true }, expiresAt: { $gt: now } },
        { $setOnInsert: { createdAt: now }, $set: { eventWritten: true, reservedAt: now, expiresAt: new Date(now.getTime() + dedupeWindowMs) } },
        { upsert: true }
      );
      if (reservation.matchedCount === 1) return;
      const existing = await dedupeCollection.findOne({ _id: dedupeKey }, { projection: { eventWritten: 1 } });
      if (existing?.eventWritten === true) return;
    }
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
  } catch {
    // Telemetry is best-effort and must never turn a login attempt into an outage.
  }
}
