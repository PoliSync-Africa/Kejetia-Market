import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { retryPendingOrderEmails } from "@/lib/order-notifications";
import { retryPendingVendorBillingNotifications } from "@/lib/vendor-billing-notifications";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const token = supplied.slice(7).trim();
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Scheduled email retry is not configured." }, { status: 503 });
  }
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const db = await getDatabase();
    const result = await retryPendingOrderEmails(db, 50);
    const billingNotifications = await retryPendingVendorBillingNotifications(db, 50);
    return NextResponse.json({ ok: true, ...result, billingNotifications }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to retry queued order emails." }, { status: 503 });
  }
}
