import { NextResponse } from "next/server";

// Flutterwave is intentionally disabled. Kejetia Market accepts Paystack only.
export async function POST() {
  return NextResponse.json(
    { error: "Flutterwave is disabled. Paystack is the only supported payment provider." },
    { status: 410 }
  );
}
