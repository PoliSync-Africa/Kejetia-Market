import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const databaseConfigured = Boolean(process.env.MONGODB_URI);
  const paymentConfigured = Boolean(process.env.PAYSTACK_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY);

  return NextResponse.json({
    status: "ok",
    service: "kejetia-market",
    timestamp: new Date().toISOString(),
    configuration: {
      databaseConfigured,
      paymentProviderConfigured: paymentConfigured,
      authenticationConfigured: Boolean(process.env.AUTH_SECRET)
    },
    note: "Configuration presence does not prove external services or transactions are healthy."
  });
}
