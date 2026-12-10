import type { Db } from "mongodb";

export function isSoundboxStagingEnvironment() {
  return Boolean(process.env.NODE_ENV === "production" && process.env.RENDER_SERVICE_ID?.trim() && process.env.RENDER_GIT_BRANCH?.trim() && process.env.RENDER_GIT_BRANCH !== "main" && process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true");
}

export function validateSoundboxEvent(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const x = value as Record<string, unknown>;
  if (!["health-check", "experience-snapshot"].includes(String(x.eventType))) return null;
  if (!["passed", "warning", "failed"].includes(String(x.result))) return null;
  if (typeof x.route !== "string" || !x.route.startsWith("/") || x.route.startsWith("//") || x.route.length > 180) return null;
  if (x.durationMs !== undefined && (typeof x.durationMs !== "number" || !Number.isFinite(x.durationMs) || x.durationMs < 0 || x.durationMs > 120000)) return null;
  let viewport: { width: number; height: number } | undefined;
  if (x.viewport !== undefined) {
    if (!x.viewport || typeof x.viewport !== "object" || Array.isArray(x.viewport)) return null;
    const v = x.viewport as Record<string, unknown>;
    if (typeof v.width !== "number" || !Number.isInteger(v.width) || v.width < 1 || v.width > 10000 || typeof v.height !== "number" || !Number.isInteger(v.height) || v.height < 1 || v.height > 10000) return null;
    viewport = { width: v.width, height: v.height };
  }
  if (!Array.isArray(x.details) || x.details.length > 8 || x.details.some(d => typeof d !== "string" || d.length > 240)) return null;
  return { eventType: x.eventType as "health-check" | "experience-snapshot", result: x.result as "passed" | "warning" | "failed", route: x.route, ...(typeof x.durationMs === "number" ? { durationMs: Math.round(x.durationMs) } : {}), ...(viewport ? { viewport } : {}), details: x.details as string[] };
}

export async function ensureSoundboxIndexes(db: Db) {
  await db.collection("super_admin_soundbox_test_events").createIndex({ createdAt: -1 }, { name: "soundbox_events_created_at" });
}
