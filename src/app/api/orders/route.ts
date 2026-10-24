import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    { error: "Order history is available after a customer account is authenticated." },
    { status: 401, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() {
  return NextResponse.json(
    { error: "Checkout is not yet enabled. Orders require authentication, authoritative stock and price validation, and verified payment integration." },
    { status: 501, headers: { "Cache-Control": "no-store" } }
  );
}
