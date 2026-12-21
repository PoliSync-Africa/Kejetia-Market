import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type CheckStatus = "configured" | "partial" | "not_configured";

function configurationStatus(values: string[]): CheckStatus {
  const present = values.filter((value) => value.trim().length > 0).length;
  if (present === values.length) return "configured";
  if (present === 0) return "not_configured";
  return "partial";
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json(
      { error: "Super Admin access with recent MFA is required." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let database: "reachable" | "unreachable" | "not_configured" = "not_configured";
  const databaseConfigured = process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true"
    ? Boolean(process.env.MFA_STAGING_MONGODB_URI?.trim())
    : Boolean(process.env.MONGODB_URI?.trim());
  if (databaseConfigured) {
    try {
      await (await getDatabase()).command({ ping: 1 });
      database = "reachable";
    } catch {
      database = "unreachable";
    }
  }

  const checks = {
    database,
    payments: {
      paystack: configurationStatus([process.env.PAYSTACK_SECRET_KEY || ""]),
      flutterwave: configurationStatus([process.env.FLW_SECRET_KEY || "", process.env.FLUTTERWAVE_SECRET_HASH || ""])
    },
    messaging: {
      email: configurationStatus([process.env.BREVO_API_KEY || ""]),
      sms: configurationStatus([process.env.ARKESEL_API_KEY || "", process.env.ARKESEL_SENDER_ID || ""])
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
    timestamp: new Date().toISOString(),
    scope: "Database reachability and dependency configuration only; external provider health is not actively probed.",
    checks
  }, { status: database === "reachable" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
