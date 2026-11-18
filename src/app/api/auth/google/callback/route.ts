import { NextResponse } from "next/server";
import { getAuthAppOrigin } from "@/lib/auth-app-url";

export const dynamic = "force-dynamic";

// Prevent any outstanding or manually initiated Google OAuth flow from creating a Kejetia session.
export async function GET() {
  const url = new URL("/account", getAuthAppOrigin());
  url.searchParams.set("error", "external-auth-disabled");
  return NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store" } });
}
