import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Google account authentication is disabled. Kejetia accounts use native registration and sign-in.
export async function POST() {
  return NextResponse.json(
    { error: "Google sign-in and sign-up are no longer supported. Use your Kejetia Market account." },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
