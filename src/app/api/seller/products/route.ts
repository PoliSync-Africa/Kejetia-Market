import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    { error: "Seller inventory requires a verified seller session." },
    { status: 401, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() {
  return NextResponse.json(
    { error: "Product creation is disabled until seller authentication, ownership checks, input validation and image storage are enabled." },
    { status: 501, headers: { "Cache-Control": "no-store" } }
  );
}
