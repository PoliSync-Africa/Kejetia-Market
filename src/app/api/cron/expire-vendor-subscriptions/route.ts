import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

async function expireSubscriptions(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: NO_STORE });
  }
  const db = await getDatabase();
  const now = new Date();
  const expired = await db.collection("seller_profiles").find({
    status: "approved",
    "vendorSubscription.currentPeriodEndAt": { $type: "date", $lte: now },
    "vendorSubscription.status": { $in: ["trial", "active"] }
  }, { projection: { _id: 1, userId: 1, vendorSubscription: 1 } }).limit(1000).toArray();
  let profilesExpired = 0;
  let listingsDeactivated = 0;
  for (const profile of expired) {
    const endAt = profile.vendorSubscription?.currentPeriodEndAt;
    const currentStatus = profile.vendorSubscription?.status;
    const result = await db.collection("seller_profiles").updateOne({
      _id: profile._id,
      status: "approved",
      "vendorSubscription.status": currentStatus,
      "vendorSubscription.currentPeriodEndAt": endAt
    }, {
      $set: { "vendorSubscription.status": "expired", "vendorSubscription.expiredAt": now, "vendorSubscription.updatedAt": now }
    });
    if (result.modifiedCount !== 1) continue;
    profilesExpired++;
    const sellerId = String(profile.userId || "");
    const productResult = await db.collection("products").updateMany(
      { sellerId, status: "active" },
      { $set: { status: "inactive", subscriptionDeactivatedAt: now, updatedAt: now } }
    );
    listingsDeactivated += productResult.modifiedCount;
    await db.collection("admin_audit_log").insertOne({
      action: "vendor_subscription_expired",
      actorRole: "system_cron",
      targetType: "vendor_subscription",
      targetId: profile.userId,
      previousStatus: currentStatus,
      resultingStatus: "expired",
      listingsDeactivated: productResult.modifiedCount,
      periodEndAt: endAt,
      createdAt: now
    });
  }
  return NextResponse.json({ ok: true, profilesExpired, listingsDeactivated }, { headers: NO_STORE });
}

export async function GET(request: Request) { return expireSubscriptions(request); }
export async function POST(request: Request) { return expireSubscriptions(request); }
