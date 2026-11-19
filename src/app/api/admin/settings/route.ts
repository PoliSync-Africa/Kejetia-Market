import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";

export const dynamic = "force-dynamic";

type PlatformSettingsRecord = { _id: string; defaultLowStockThreshold?: number; maintenanceMode?: boolean; updatedAt?: Date; updatedBy?: string };

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const [settings, activeProducts, pendingSellerApplications] = await Promise.all([
    db.collection<PlatformSettingsRecord>("platform_settings").findOne({ _id: "marketplace" }),
    db.collection("products").countDocuments({ status: "active" }),
    db.collection("seller_profiles").countDocuments({ status: "pending" })
  ]);
  const configuredThreshold = settings?.defaultLowStockThreshold;
  const defaultLowStockThreshold = typeof configuredThreshold === "number" && Number.isSafeInteger(configuredThreshold) && configuredThreshold >= 0 && configuredThreshold <= 100000 ? configuredThreshold : 20;
  return NextResponse.json({
    settings: {
      platformFeePercent: DEFAULT_PLATFORM_FEE_BPS / 100,
      currency: "GHS",
      defaultLowStockThreshold,
      maintenanceMode: settings?.maintenanceMode === true,
      sellerListingRequiresApproval: true,
      taxCollectionEnabled: false,
      writableConfigurationAvailable: true,
      editableSettings: ["defaultLowStockThreshold", "maintenanceMode"]
    },
    operationalCounts: { activeProducts, pendingSellerApplications },
    notice: "The default low-stock threshold is configurable here. Platform fee, tax and seller-approval policy remain read-only because changing them requires coordinated updates across checkout, payment and seller workflows."
  }, { headers: { "Cache-Control": "no-store" } });
}


export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 300) : "";

  if (Object.prototype.hasOwnProperty.call(parsed.value, "maintenanceMode")) {
    const maintenanceMode = parsed.value.maintenanceMode;
    if (typeof maintenanceMode !== "boolean" || reason.length < 8) {
      return NextResponse.json({ error: "Choose a valid maintenance mode state and provide a reason of at least 8 characters." }, { status: 400 });
    }
    const client = await getMongoClient();
    const db = await getDatabase();
    const session = client.startSession();
    const now = new Date();
    let previousMode = false;
    try {
      await session.withTransaction(async () => {
        const current = await db.collection<PlatformSettingsRecord>("platform_settings").findOne(
          { _id: "marketplace" }, { session, projection: { maintenanceMode: 1 } }
        );
        previousMode = current?.maintenanceMode === true;
        await db.collection<PlatformSettingsRecord>("platform_settings").updateOne(
          { _id: "marketplace" },
          { $set: { maintenanceMode, updatedAt: now, updatedBy: admin._id } },
          { upsert: true, session }
        );
        await db.collection("admin_audit_log").insertOne({
          actorId: admin._id,
          actorType: "super_admin",
          action: "platform_maintenance_mode_changed",
          targetType: "platform_settings",
          targetId: "marketplace",
          settingName: "maintenanceMode",
          previousValue: previousMode,
          nextValue: maintenanceMode,
          reason,
          createdAt: now
        }, { session });
      });
    } finally {
      await session.endSession();
    }
    return NextResponse.json({ ok: true, maintenanceMode, previousValue: previousMode }, { headers: { "Cache-Control": "no-store" } });
  }

  const threshold = parsed.value.defaultLowStockThreshold;
  if (!Number.isSafeInteger(threshold) || (threshold as number) < 0 || (threshold as number) > 100000 || reason.length < 8) {
    return NextResponse.json({ error: "Enter a whole-number threshold from 0 to 100,000 and a reason of at least 8 characters." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = await getDatabase();
  const session = client.startSession();
  const now = new Date();
  let previousThreshold = 20;
  try {
    await session.withTransaction(async () => {
      const current = await db.collection<PlatformSettingsRecord>("platform_settings").findOne({ _id: "marketplace" }, { session, projection: { defaultLowStockThreshold: 1 } });
      const raw = current?.defaultLowStockThreshold;
      previousThreshold = typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0 && raw <= 100000 ? raw : 20;
      await db.collection<PlatformSettingsRecord>("platform_settings").updateOne(
        { _id: "marketplace" },
        { $set: { defaultLowStockThreshold: threshold as number, updatedAt: now, updatedBy: admin._id } },
        { upsert: true, session }
      );
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "platform_setting_updated",
        targetType: "platform_settings",
        targetId: "marketplace",
        settingName: "defaultLowStockThreshold",
        previousValue: previousThreshold,
        nextValue: threshold as number,
        reason,
        createdAt: now
      }, { session });
    });
  } finally {
    await session.endSession();
  }
  return NextResponse.json({ ok: true, defaultLowStockThreshold: threshold, previousValue: previousThreshold }, { headers: { "Cache-Control": "no-store" } });
}
