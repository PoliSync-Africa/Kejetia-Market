import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Buyer checkout is retired for the open marketplace. Historical payment
// callbacks/webhooks remain available to reconcile transactions already started.
export async function POST() {
  return NextResponse.json({
    error: "Marketplace checkout is unavailable. Contact the seller directly to arrange payment."
  }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
