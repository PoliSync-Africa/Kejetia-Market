import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const databaseConfigured = Boolean(process.env.MONGODB_URI);
  // Paystack is the only supported payment provider. A legacy Flutterwave
  // environment variable must not make the health endpoint report payments ready.
  const paymentConfigured = Boolean(process.env.PAYSTACK_SECRET_KEY);
  const authenticationConfigured = Boolean(process.env.AUTH_SECRET);

  if (!databaseConfigured) {
    return NextResponse.json({
      status: "degraded",
      service: "kejetia-market",
      timestamp: new Date().toISOString(),
      checks: { database: "not_configured" },
      configuration: { databaseConfigured, paymentProviderConfigured: paymentConfigured, authenticationConfigured }
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    // getDatabase uses MongoDB's bounded server selection timeout; ping performs no writes.
    await (await getDatabase()).command({ ping: 1 });
    return NextResponse.json({
      status: "ok",
      service: "kejetia-market",
      timestamp: new Date().toISOString(),
      checks: { database: "reachable" },
      configuration: { databaseConfigured, paymentProviderConfigured: paymentConfigured, authenticationConfigured }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({
      status: "degraded",
      service: "kejetia-market",
      timestamp: new Date().toISOString(),
      checks: { database: "unreachable" },
      configuration: { databaseConfigured, paymentProviderConfigured: paymentConfigured, authenticationConfigured }
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
