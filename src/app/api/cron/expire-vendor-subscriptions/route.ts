import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { sendBrevoEmail } from "@/lib/brevo-email";
import { decideLegacyVendorTransition } from "@/lib/vendor-subscription-transition-policy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

async function expireSubscriptions(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  const token = supplied.startsWith("Bearer ") ? supplied.slice(7).trim() : "";
  const expectedBuffer = Buffer.from(secret || "");
  const suppliedBuffer = Buffer.from(token);
  const authorized = Boolean(secret) && supplied.startsWith("Bearer ") &&
    expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
  if (!authorized) {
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
      const observedEnd = subscription.currentPeriodEndAt;
      const observedStatus = subscription.status;
      const legacyProfileGuard = {
        _id: profile._id,
        status: "approved",
        "vendorSubscription.transitionPeriodApplied": { $ne: true },
        ...(observedEnd === undefined
          ? { "vendorSubscription.currentPeriodEndAt": { $exists: false } }
          : { "vendorSubscription.currentPeriodEndAt": observedEnd }),
        ...(observedStatus === undefined
          ? { "vendorSubscription.status": { $exists: false } }
          : { "vendorSubscription.status": observedStatus })
      };
      const existingEnd = observedEnd instanceof Date ? observedEnd : null;
      const decision = decideLegacyVendorTransition({
        now,
        transitionEndsAt: transition.endsAt,
        existingEnd,
        existingStatus: subscription.status
      });
      if (decision.kind === "skip") {
        await db.collection("seller_profiles").updateOne(
          legacyProfileGuard,
          { $set: {
            "vendorSubscription.transitionPeriodApplied": true,
            "vendorSubscription.transitionSkippedReason": decision.reason,
            "vendorSubscription.updatedAt": now
          } }
        );
        continue;
      }
      const hasLongerExistingPeriod = !decision.transitionPeriod;
      const nextStatus = decision.status;
      const nextEnd = decision.endAt;
      const result = await db.collection("seller_profiles").updateOne(
        legacyProfileGuard,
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
            { sellerId: String(profile.userId), status: "inactive", subscriptionDeactivatedAt: { $exists: true } },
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
    // The profile transition and listing deactivation must commit atomically.
    // Paystack renewal updates the same profile inside a transaction, so MongoDB
    // write conflicts serialize the two operations instead of allowing a stale
    // expiry pass to deactivate listings after renewal has restored them.
    const client = await getMongoClient();
    const session = client.startSession();
    let expiredThisProfile = false;
    let listingsThisProfile = 0;
    try {
      await session.withTransaction(async () => {
        expiredThisProfile = false;
        listingsThisProfile = 0;
        const result = await db.collection("seller_profiles").updateOne({
          _id: profile._id,
          status: "approved",
          "vendorSubscription.status": currentStatus,
          "vendorSubscription.currentPeriodEndAt": endAt
        }, {
          $set: { "vendorSubscription.status": "expired", "vendorSubscription.expiredAt": now, "vendorSubscription.updatedAt": now }
        }, { session });
        if (result.modifiedCount !== 1) return;
        const sellerId = String(profile.userId || "");
        const productResult = await db.collection("products").updateMany(
          { sellerId, status: "active" },
          { $set: { status: "inactive", subscriptionDeactivatedAt: now, updatedAt: now } },
          { session }
        );
        listingsThisProfile = productResult.modifiedCount;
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
        }, { session });
        expiredThisProfile = true;
      });
    } finally {
      await session.endSession();
    }
    if (!expiredThisProfile) continue;
    profilesExpired++;
    listingsDeactivated += listingsThisProfile;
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
        textContent: "Hello " + String(user.firstName || "Vendor") + ", your Kejetia Market " + label + " ends on " + endDate + ". Renew before expiry to keep your shop and listings visible. Eligible vendors pay an introductory GH₵40 per month for their first three paid months, charged one month at a time; the standard price is then GH₵85 per month. Annual plan: GH₵960 per year.",
        htmlContent: "<p>Hello " + safeName + ",</p><p>Your Kejetia Market " + label + " ends on <strong>" + endDate + "</strong>. Renew before expiry to keep your shop and listings visible.</p><p>Eligible vendors pay an introductory <strong>GH₵40 per month</strong> for their first three paid months, charged one month at a time; the standard price is then <strong>GH₵85 per month</strong>. Annual plan: <strong>GH₵960 per year</strong>.</p>"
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
