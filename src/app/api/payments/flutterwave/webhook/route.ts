import { NextResponse } from "next/server";

// Flutterwave webhooks are disabled. Paystack is the only supported payment provider.
export async function POST() {
  return NextResponse.json({ error: "Flutterwave is disabled. Paystack is the only supported payment provider." }, { status: 410 });
}
