import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    { error: "Cart persistence requires authenticated accounts and has not been enabled yet." },
    { status: 501, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() {
  return NextResponse.json(
    { error: "Cart changes are not accepted until server-side authentication, stock checks and price validation are implemented." },
    { status: 501, headers: { "Cache-Control": "no-store" } }
  );
}
