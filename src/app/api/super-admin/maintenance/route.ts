import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

type MaintenanceMode = "off" | "on" | "scheduled";
type MaintenanceSettings = {
  _id: string;
  maintenanceMode?: MaintenanceMode;
  maintenanceStartAt?: Date;
  maintenanceEndAt?: Date;
  maintenanceMessage?: string;
  maintenanceUpdatedAt?: Date;
  maintenanceUpdatedBy?: string;
};

function safeMode(value: unknown): MaintenanceMode {
  return value === "on" || value === "scheduled" ? value : "off";
}

function serialise(settings: MaintenanceSettings | null) {
  return {
    mode: safeMode(settings?.maintenanceMode),
    startAt: settings?.maintenanceStartAt instanceof Date ? settings.maintenanceStartAt.toISOString() : null,
    endAt: settings?.maintenanceEndAt instanceof Date ? settings.maintenanceEndAt.toISOString() : null,
    message: typeof settings?.maintenanceMessage === "string" ? settings.maintenanceMessage : "",
    updatedAt: settings?.maintenanceUpdatedAt instanceof Date ? settings.maintenanceUpdatedAt.toISOString() : null,
  };
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const settings = await db.collection<MaintenanceSettings>("platform_settings").findOne(
    { _id: "marketplace" },
    { projection: { maintenanceMode: 1, maintenanceStartAt: 1, maintenanceEndAt: 1, maintenanceMessage: 1, maintenanceUpdatedAt: 1 } }
  );
  return NextResponse.json({ maintenance: serialise(settings) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const rawMode = parsed.value.mode;
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 300) : "";
  const message = typeof parsed.value.message === "string" ? parsed.value.message.trim().slice(0, 500) : "";
  if (rawMode !== "off" && rawMode !== "on" && rawMode !== "scheduled") {
    return NextResponse.json({ error: "Choose Off, On now, or Scheduled." }, { status: 400 });
  }
  const mode: MaintenanceMode = rawMode;
  if (reason.length < 8) return NextResponse.json({ error: "Enter a reason of at least 8 characters for the audit log." }, { status: 400 });
  if (message.length < 8) return NextResponse.json({ error: "Enter a customer-facing maintenance message of at least 8 characters." }, { status: 400 });

  let startAt: Date | null = null;
  let endAt: Date | null = null;
  const db = await getDatabase();
  if (mode === "scheduled") {
    const rawStart = parsed.value.startAt;
    const rawEnd = parsed.value.endAt;
    if (typeof rawStart !== "string" || typeof rawEnd !== "string") {
      return NextResponse.json({ error: "Provide a start and end time for scheduled maintenance." }, { status: 400 });
    }
    startAt = new Date(rawStart);
    endAt = new Date(rawEnd);
    const currentSchedule = await db.collection<MaintenanceSettings>("platform_settings").findOne(
      { _id: "marketplace" },
      { projection: { maintenanceMode: 1, maintenanceStartAt: 1, maintenanceEndAt: 1 } }
    );
    const nowMs = Date.now();
    const currentStartMs = currentSchedule?.maintenanceStartAt instanceof Date
      ? currentSchedule.maintenanceStartAt.getTime()
      : NaN;
    const currentEndMs = currentSchedule?.maintenanceEndAt instanceof Date
      ? currentSchedule.maintenanceEndAt.getTime()
      : NaN;
    // Permit editing an existing schedule after it has started, but only while
    // that stored window is active and the replacement still ends in the future.
    const resavingActiveSchedule =
      currentSchedule?.maintenanceMode === "scheduled" &&
      Number.isFinite(currentStartMs) &&
      Number.isFinite(currentEndMs) &&
      currentStartMs <= nowMs &&
      currentEndMs > nowMs &&
      currentStartMs === startAt.getTime();
    if (
      !Number.isFinite(startAt.getTime()) ||
      !Number.isFinite(endAt.getTime()) ||
      (startAt.getTime() <= nowMs && !resavingActiveSchedule) ||
      endAt.getTime() <= startAt.getTime() ||
      (resavingActiveSchedule && endAt.getTime() <= nowMs)
    ) {
      return NextResponse.json({ error: "Scheduled start must be in the future unless updating an active schedule; the end must remain in the future and later than the start." }, { status: 400 });
    }
    if (endAt.getTime() - startAt.getTime() > 7 * 24 * 60 * 60 * 1000) {
      return NextResponse.json({ error: "A maintenance window cannot exceed 7 days." }, { status: 400 });
    }
  }

  const client = await getMongoClient();
  const session = client.startSession();
  const now = new Date();
  try {
    await session.withTransaction(async () => {
      const collection = db.collection<MaintenanceSettings>("platform_settings");
      const current = await collection.findOne({ _id: "marketplace" }, { session });
      const previous = serialise(current);
      const next = {
        maintenanceMode: mode,
        ...(mode === "scheduled" ? { maintenanceStartAt: startAt!, maintenanceEndAt: endAt! } : {}),
        maintenanceMessage: message,
        maintenanceUpdatedAt: now,
        maintenanceUpdatedBy: admin._id,
        updatedAt: now,
        updatedBy: admin._id,
      };
      await collection.updateOne(
        { _id: "marketplace" },
        {
          $set: next,
          ...(mode !== "scheduled" ? { $unset: { maintenanceStartAt: "", maintenanceEndAt: "" } } : {}),
        },
        { upsert: true, session }
      );
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "maintenance_mode_updated",
        targetType: "platform_settings",
        targetId: "marketplace",
        previousValue: previous,
        nextValue: { mode, startAt: startAt?.toISOString() ?? null, endAt: endAt?.toISOString() ?? null, message },
        reason,
        createdAt: now,
      }, { session });
    });
  } finally {
    await session.endSession();
  }

  return NextResponse.json({ ok: true, maintenance: { mode, startAt: startAt?.toISOString() ?? null, endAt: endAt?.toISOString() ?? null, message, updatedAt: now.toISOString() } }, { headers: { "Cache-Control": "no-store" } });
}
