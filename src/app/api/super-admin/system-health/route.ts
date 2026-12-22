import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CheckStatus = "configured" | "partial" | "not_configured";

function configurationStatus(values: string[]): CheckStatus {
  const present = values.filter((value) => value.trim().length > 0).length;
  if (present === values.length) return "configured";
  if (present === 0) return "not_configured";
  return "partial";
}

export async function GET() {
  const timestamp = new Date().toISOString();
  const admin = await getCurrentSuperAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Super Admin access required.", code: "SUPER_ADMIN_AUTH_REQUIRED", timestamp },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const recentlyVerifiedAdmin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentlyVerifiedAdmin) {
    return NextResponse.json(
      { error: "Recent Super Admin security verification is required.", code: "RECENT_MFA_REQUIRED", timestamp },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let database: "reachable" | "unreachable" | "not_configured" = "not_configured";
  let databaseLatencyMs: number | null = null;
  const databaseConfigured = process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true"
    ? Boolean(process.env.MFA_STAGING_MONGODB_URI?.trim())
    : Boolean(process.env.MONGODB_URI?.trim());
  if (databaseConfigured) {
    const startedAt = Date.now();
    try {
      await (await getDatabase()).command({ ping: 1 }, { timeoutMS: 3000 });
      database = "reachable";
      databaseLatencyMs = Date.now() - startedAt;
    } catch {
      // Keep provider/database exception details out of the privileged diagnostics payload.
      database = "unreachable";
      databaseLatencyMs = Date.now() - startedAt;
    }
  }

  const verificationPepper = process.env.EMAIL_VERIFICATION_CODE_PEPPER || process.env.AUTH_SECRET || "";
  const verificationPepperConfigured = verificationPepper.length >= 32;
  const checks = {
    database,
    databaseLatencyMs,
    payments: {
      paystack: configurationStatus([process.env.PAYSTACK_SECRET_KEY || ""]),
      flutterwave: configurationStatus([process.env.FLW_SECRET_KEY || "", process.env.FLW_SECRET_HASH || ""])
    },
    messaging: {
      email: configurationStatus([process.env.BREVO_API_KEY || ""]),
      sms: configurationStatus([process.env.ARKESEL_API_KEY || "", process.env.ARKESEL_SENDER_ID || "", verificationPepperConfigured ? "configured" : ""])
    },
    objectStorage: configurationStatus([
      process.env.R2_ACCOUNT_ID || "",
      process.env.R2_BUCKET_NAME || "",
      process.env.R2_ENDPOINT || "",
      process.env.R2_PUBLIC_URL || "",
      process.env.R2_ACCESS_KEY_ID || "",
      process.env.R2_SECRET_ACCESS_KEY || ""
    ]),
    ai: { gemini: configurationStatus([process.env.GEMINI_API_KEY || ""]) }
  };

  return NextResponse.json({
    status: database === "reachable" ? "ok" : "degraded",
    service: "kejetia-market",
    timestamp,
    scope: "Read-only database reachability and dependency configuration checks. Provider credentials, delivery, quotas and external uptime are not actively verified.",
    checks
  }, { status: database === "reachable" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
