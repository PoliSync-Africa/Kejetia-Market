import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

type PlatformSettingsRecord = { _id: string; defaultLowStockThreshold?: number; updatedAt?: Date; updatedBy?: string };

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const db = await getDatabase();
  // Audit before reading settings or operational counts; fail closed if the
  // privileged read cannot be recorded.
  try {
    await db.collection("admin_audit_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "super_admin_platform_settings_viewed",
      targetType: "platform_settings",
      targetId: "marketplace",
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Platform settings are unavailable because access could not be audited." }, { status: 503, headers: NO_STORE });
  }
  const [settings, activeProducts, pendingSellerApplications] = await Promise.all([
    db.collection<PlatformSettingsRecord>("platform_settings").findOne({ _id: "marketplace" }),
    db.collection("products").countDocuments({ status: "active" }),
    db.collection("seller_profiles").countDocuments({ status: "pending" })
  ]);
  const configuredThreshold = settings?.defaultLowStockThreshold;
  const defaultLowStockThreshold = typeof configuredThreshold === "number" && Number.isSafeInteger(configuredThreshold) && configuredThreshold >= 0 && configuredThreshold <= 100000 ? configuredThreshold : 20;
  return NextResponse.json({
    settings: {
      currency: "GHS",
      defaultLowStockThreshold,
      sellerListingRequiresApproval: true,
      taxCollectionEnabled: false,
      writableConfigurationAvailable: true,
      editableSettings: ["defaultLowStockThreshold"]
    },
    operationalCounts: { activeProducts, pendingSellerApplications },
    notice: "The default low-stock threshold is configurable here. Vendor subscription prices are GH₵85 monthly and GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months; payment verification, trial eligibility and expiry enforcement are handled by the subscription workflow."
  }, { headers: NO_STORE });
}


export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const threshold = parsed.value.defaultLowStockThreshold;
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 300) : "";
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
  return NextResponse.json({ ok: true, defaultLowStockThreshold: threshold, previousValue: previousThreshold }, { headers: NO_STORE });
}
