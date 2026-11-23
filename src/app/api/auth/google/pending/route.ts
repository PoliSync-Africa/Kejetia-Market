import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Google-based account prefill is disabled; account details must be submitted directly to Kejetia.
export async function GET() {
  return NextResponse.json(
    { error: "Google sign-up is disabled. Register directly with Kejetia Market." },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
