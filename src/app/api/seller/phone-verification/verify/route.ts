import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST() {
  return NextResponse.json(
    { error: "Phone OTP is not available through registration. Verify your email address to continue." },
    { status: 410, headers: NO_STORE }
  );
}
