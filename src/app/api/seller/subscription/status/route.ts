import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role !== "seller" || user.sellerStatus !== "approved") return NextResponse.json({ error: "An approved Vendor Account is required." }, { status: 403, headers: NO_STORE });
  const db = await getDatabase();
  const profile = await db.collection("seller_profiles").findOne({ userId: user._id, status: "approved" }, {
    projection: { vendorSubscription: 1 }
  });
  if (!profile) return NextResponse.json({ error: "Approved vendor profile not found." }, { status: 404, headers: NO_STORE });
  const subscription = profile.vendorSubscription || {};
  const now = new Date();
  const rawEnd = subscription.currentPeriodEndAt;
  const parsedEnd = rawEnd instanceof Date ? rawEnd : typeof rawEnd === "string" ? new Date(rawEnd) : null;
  const end = parsedEnd && Number.isFinite(parsedEnd.getTime()) ? parsedEnd : null;
  const isWithinPeriod = Boolean(end && end > now);
  const status = isWithinPeriod && subscription.status === "trial" ? "trial"
    : isWithinPeriod && subscription.status === "active" ? "active"
    : "expired";
  return NextResponse.json({
    status,
    currency: "GHS",
    monthlyPriceGhs: 100,
    yearlyPriceGhs: 1050,
    plan: subscription.plan === "yearly" ? "yearly" : subscription.plan === "monthly" ? "monthly" : null,
    transitionPeriod: subscription.transitionPeriod === true,
    renewalReminderDays: 7,
    trialStartedAt: subscription.trialStartedAt || null,
    trialEndsAt: subscription.trialEndsAt || null,
    currentPeriodEndAt: end,
    daysRemaining: end && end > now ? Math.ceil((end.getTime() - now.getTime()) / 86400000) : 0,
    canRenew: true
  }, { headers: NO_STORE });
}
