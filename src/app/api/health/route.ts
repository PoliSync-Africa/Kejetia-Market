import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "kejetia-market",
    timestamp: new Date().toISOString(),
    features: {
      databaseConfigured: Boolean(process.env.MONGODB_URI),
      paymentProviderConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY)
    }
  });
}
