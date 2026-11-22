import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { sendBrevoEmail } from "@/lib/brevo-email";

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
  // Persist one transition anchor; repeated cron runs must never reset deadlines.
  const settings = db.collection<{ _id: string; startedAt?: Date; endsAt?: Date; createdAt?: Date }>("platform_settings");
  let transition = await settings.findOne({ _id: "vendor_subscription_transition" });
  if (!transition) {
    try {
      await settings.insertOne({ _id: "vendor_subscription_transition", startedAt: now, endsAt: new Date(now.getTime() + 30 * 86400000), createdAt: now });
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    }
    transition = await settings.findOne({ _id: "vendor_subscription_transition" });
  }
  let transitionInitialized = 0;
  if (transition?.startedAt instanceof Date && transition?.endsAt instanceof Date) {
    const legacy = await db.collection("seller_profiles").find(
      { status: "approved", "vendorSubscription.transitionPeriodApplied": { $ne: true } },
      { projection: { _id: 1, userId: 1, reviewedAt: 1, createdAt: 1, vendorSubscription: 1 } }
    ).limit(1000).toArray();
    for (const profile of legacy) {
      const approvedAt = profile.reviewedAt instanceof Date ? profile.reviewedAt : profile.createdAt instanceof Date ? profile.createdAt : null;
      if (approvedAt && approvedAt >= transition.startedAt) continue;

      const subscription = profile.vendorSubscription || {};
      if (transition.endsAt <= now) {
        await db.collection("seller_profiles").updateOne(
          { _id: profile._id, status: "approved", "vendorSubscription.transitionPeriodApplied": { $ne: true } },
          { $set: { "vendorSubscription.transitionPeriodApplied": true, "vendorSubscription.transitionSkippedReason": "transition_window_ended", "vendorSubscription.updatedAt": now } }
        );
        continue;
      }
      const existingEnd = subscription.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
      const existingStatus = subscription.status;
      // The shared transition is not a reason to erase paid time or resurrect
      // a subscription that has already expired. Expired sellers must renew
      // through the verified payment flow, which restores expiry-hidden listings.
      if (existingStatus === "expired" || (existingEnd && existingEnd <= now && existingStatus !== "active" && existingStatus !== "trial")) {
        await db.collection("seller_profiles").updateOne(
          { _id: profile._id, status: "approved", "vendorSubscription.transitionPeriodApplied": { $ne: true } },
          { $set: { "vendorSubscription.transitionPeriodApplied": true, "vendorSubscription.transitionSkippedReason": "existing_subscription_expired", "vendorSubscription.updatedAt": now } }
        );
        continue;
      }

      // A currently valid paid/trial period that extends past the shared
      // transition deadline must retain its existing status and end date.
      const hasLongerExistingPeriod = existingEnd && existingEnd > transition.endsAt;
      const nextStatus = hasLongerExistingPeriod ? existingStatus : "active";
      const nextEnd = hasLongerExistingPeriod ? existingEnd : transition.endsAt;
      const result = await db.collection("seller_profiles").updateOne(
        {
          _id: profile._id,
          status: "approved",
          "vendorSubscription.transitionPeriodApplied": { $ne: true },
          ...(existingEnd ? { "vendorSubscription.currentPeriodEndAt": existingEnd } : {})
        },
        { $set: {
          "vendorSubscription.status": nextStatus,
          "vendorSubscription.transitionPeriod": !hasLongerExistingPeriod,
          "vendorSubscription.transitionPeriodApplied": true,
          "vendorSubscription.transitionStartedAt": transition.startedAt,
          "vendorSubscription.currentPeriodEndAt": nextEnd,
          "vendorSubscription.updatedAt": now
        } }
      );
      if (result.modifiedCount === 1) {
        transitionInitialized++;
        // Restore only listings explicitly hidden by subscription expiry, and
        // only when this transition grants a current entitlement. Moderation-
        // or seller-disabled listings do not carry this marker and stay hidden.
        if (!hasLongerExistingPeriod && transition.endsAt > now && profile.userId) {
          await db.collection("products").updateMany(
            { sellerId: String(profile.userId), subscriptionDeactivatedAt: { $exists: true } },
            { $set: { status: "active", updatedAt: now }, $unset: { subscriptionDeactivatedAt: "" } }
          );
        }
      }
    }
  }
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
  // The daily cron sends one reminder for each period ending in seven days.
  const reminderStart = new Date(now.getTime() + 7 * 86400000);
  const reminderEnd = new Date(now.getTime() + 8 * 86400000);
  const staleClaimBefore = new Date(now.getTime() - 30 * 60 * 1000);
  const due = await db.collection("seller_profiles").find({
    status: "approved",
    "vendorSubscription.status": { $in: ["trial", "active"] },
    "vendorSubscription.currentPeriodEndAt": { $gt: reminderStart, $lte: reminderEnd },
    $or: [
      { "vendorSubscription.renewalReminderSentForEndAt": { $exists: false } },
      { $expr: { $ne: ["$vendorSubscription.renewalReminderSentForEndAt", "$vendorSubscription.currentPeriodEndAt"] } }
    ]
  }, { projection: { _id: 1, userId: 1, vendorSubscription: 1 } }).limit(1000).toArray();
  let remindersSent = 0;
  for (const profile of due) {
    const endAt = profile.vendorSubscription?.currentPeriodEndAt;
    if (!(endAt instanceof Date) || !profile.userId) continue;
    const claim = await db.collection("seller_profiles").updateOne({
      _id: profile._id,
      status: "approved",
      "vendorSubscription.currentPeriodEndAt": endAt,
      $or: [
        { "vendorSubscription.renewalReminderClaimedForEndAt": { $exists: false } },
        { "vendorSubscription.renewalReminderClaimedForEndAt": { $ne: endAt } },
        { "vendorSubscription.renewalReminderClaimedAt": { $exists: false } },
        { "vendorSubscription.renewalReminderClaimedAt": { $lte: staleClaimBefore } }
      ]
    }, { $set: { "vendorSubscription.renewalReminderClaimedForEndAt": endAt, "vendorSubscription.renewalReminderClaimedAt": now } });
    if (claim.modifiedCount !== 1) continue;
    try {
      const user = await db.collection("users").findOne({ _id: profile.userId }, { projection: { email: 1, firstName: 1 } });
      if (typeof user?.email !== "string" || !user.email) throw new Error("VENDOR_EMAIL_MISSING");
      const label = profile.vendorSubscription?.status === "trial" ? "free trial" : "subscription";
      const endDate = endAt.toLocaleDateString("en-GH", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
      const safeName = String(user.firstName || "Vendor").replace(/[&<>"]/g, "");
      await sendBrevoEmail({
        to: user.email,
        subject: "Kejetia Market vendor renewal reminder",
        textContent: "Hello " + String(user.firstName || "Vendor") + ", your Kejetia Market " + label + " ends on " + endDate + ". Renew before expiry to keep your shop and listings visible. Monthly: GH₵100. Yearly: GH₵1,050.",
        htmlContent: "<p>Hello " + safeName + ",</p><p>Your Kejetia Market " + label + " ends on <strong>" + endDate + "</strong>. Renew before expiry to keep your shop and listings visible.</p><p>Monthly: <strong>GH₵100</strong>. Yearly: <strong>GH₵1,050</strong>.</p>"
      });
      await db.collection("seller_profiles").updateOne(
        { _id: profile._id, "vendorSubscription.currentPeriodEndAt": endAt },
        { $set: { "vendorSubscription.renewalReminderSentForEndAt": endAt, "vendorSubscription.renewalReminderSentAt": now }, $unset: { "vendorSubscription.renewalReminderClaimedForEndAt": "", "vendorSubscription.renewalReminderClaimedAt": "" } }
      );
      remindersSent++;
    } catch {
      await db.collection("seller_profiles").updateOne(
        { _id: profile._id, "vendorSubscription.currentPeriodEndAt": endAt, "vendorSubscription.renewalReminderClaimedForEndAt": endAt },
        { $unset: { "vendorSubscription.renewalReminderClaimedForEndAt": "", "vendorSubscription.renewalReminderClaimedAt": "" } }
      );
    }
  }
  return NextResponse.json({ ok: true, transitionInitialized, profilesExpired, listingsDeactivated, remindersSent }, { headers: NO_STORE });
}

export async function GET(request: Request) { return expireSubscriptions(request); }
export async function POST(request: Request) { return expireSubscriptions(request); }
