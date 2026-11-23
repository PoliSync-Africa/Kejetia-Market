import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { FEATURED_SEASONAL_PROMOTIONS, isFeaturedSeasonalPromotionKey, type FeaturedPromotionScheduleEntry } from "@/lib/featured-promotion-calendar";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function requireAdmin() {
  return getCurrentSuperAdmin({ requireRecentMfa: true });
}

function validateSchedule(value: unknown): { ok: true; schedule: FeaturedPromotionScheduleEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length > 50) return { ok: false, error: "Provide up to 50 scheduled seasonal promotions." };
  const schedule: FeaturedPromotionScheduleEntry[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || !isFeaturedSeasonalPromotionKey((entry as Record<string, unknown>).key)) {
      return { ok: false, error: "Each schedule entry must use a supported seasonal promotion." };
    }
    const row = entry as Record<string, unknown>;
    if (typeof row.startsAt !== "string" || typeof row.endsAt !== "string") return { ok: false, error: "Every promotion needs a start and end date/time." };
    const startsAt = new Date(row.startsAt);
    const endsAt = new Date(row.endsAt);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
      return { ok: false, error: "Each promotion's end must be later than its start." };
    }
    schedule.push({ key: row.key as FeaturedPromotionScheduleEntry["key"], startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() });
  }
  const sorted = [...schedule].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  let latestEnd = Number.NEGATIVE_INFINITY;
  for (const entry of sorted) {
    const startsAt = Date.parse(entry.startsAt);
    const endsAt = Date.parse(entry.endsAt);
    if (startsAt < latestEnd) {
      return { ok: false, error: "Seasonal promotion windows cannot overlap. Schedule only one seasonal promotion at a time." };
    }
    latestEnd = Math.max(latestEnd, endsAt);
  }
  return { ok: true, schedule: sorted };
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const settings = await db.collection<{ _id: string; schedule?: unknown; updatedAt?: Date; updatedBy?: unknown; defaultLowStockThreshold?: number }>("platform_settings").findOne({ _id: "featured_promotion_calendar" });
  return NextResponse.json({
    schedule: Array.isArray(settings?.schedule) ? settings.schedule : [],
    options: FEATURED_SEASONAL_PROMOTIONS.map(({ key, label }) => ({ key, label })),
    updatedAt: settings?.updatedAt || null
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const validation = validateSchedule(parsed.value.schedule);
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 500) : "";
  if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });
  if (reason.length < 8) return NextResponse.json({ error: "Enter an audit reason of at least 8 characters." }, { status: 400 });

  const db = await getDatabase();
  const client = await getMongoClient();
  const session = client.startSession();
  const now = new Date();
  let previousSchedule: FeaturedPromotionScheduleEntry[] = [];
  try {
    await session.withTransaction(async () => {
      const settings = db.collection<{ _id: string; schedule?: unknown; updatedAt?: Date; updatedBy?: unknown; defaultLowStockThreshold?: number }>("platform_settings");
      const current = await settings.findOne({ _id: "featured_promotion_calendar" }, { session, projection: { schedule: 1 } });
      previousSchedule = Array.isArray(current?.schedule) ? current.schedule as FeaturedPromotionScheduleEntry[] : [];
      await settings.updateOne(
        { _id: "featured_promotion_calendar" },
        { $set: { schedule: validation.schedule, updatedAt: now, updatedBy: admin._id } },
        { upsert: true, session }
      );
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "featured_promotion_calendar_updated",
        targetType: "platform_settings", targetId: "featured_promotion_calendar",
        previousSchedule, nextSchedule: validation.schedule, reason, createdAt: now
      }, { session });
    });
  } finally {
    await session.endSession();
  }
  return NextResponse.json({ ok: true, schedule: validation.schedule }, { headers: { "Cache-Control": "no-store" } });
}
