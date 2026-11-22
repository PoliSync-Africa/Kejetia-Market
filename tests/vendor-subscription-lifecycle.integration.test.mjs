import test from "node:test";
import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";

const enabled = process.env.RUN_VENDOR_SUBSCRIPTION_INTEGRATION === "true";
const uri = process.env.MONGODB_URI || "";
const dbName = process.env.MONGODB_DB || "";
const baseUrl = process.env.VENDOR_SUBSCRIPTION_TEST_BASE_URL || "http://127.0.0.1:3200";

test("vendor subscription cron expires profiles, deactivates only active listings, anchors transition once, and releases failed reminder claims", {
  skip: !enabled ? "Set RUN_VENDOR_SUBSCRIPTION_INTEGRATION=true for the isolated vendor subscription integration test." : false,
  timeout: 60_000,
}, async () => {
  assert.equal(dbName, "kejetia_vendor_subscription_test", "refusing to run outside the dedicated disposable vendor subscription database");
  const parsed = new URL(uri);
  assert.equal(parsed.protocol, "mongodb:");
  assert.ok(["127.0.0.1", "localhost", "[::1]", "[::1]"].includes(parsed.hostname), "refusing to connect to remote MongoDB");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1", "application must be bound to loopback");
  assert.ok(process.env.CRON_SECRET, "test-only cron secret is required");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000, appName: "KejetiaVendorSubscriptionIntegrationTest" });
  await client.connect();
  const db = client.db(dbName);
  const profiles = db.collection("seller_profiles");
  const products = db.collection("products");
  const settings = db.collection("platform_settings");
  const audit = db.collection("admin_audit_log");
  const marker = new ObjectId().toHexString();
  const now = new Date();
  const anchorStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const anchorEnd = new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000);
  const expiredSeller = "vendor-expired-" + marker;
  const reminderSeller = "vendor-reminder-" + marker;
  const transitionSeller = "vendor-transition-" + marker;
  const expiredProfileId = new ObjectId();
  const reminderProfileId = new ObjectId();
  const transitionProfileId = new ObjectId();
  const cronUrl = new URL("/api/cron/expire-vendor-subscriptions", baseUrl);

  try {
    // This is a dedicated disposable local database, never a hosted or production target.
    await db.dropDatabase();
    await settings.insertOne({
      _id: "vendor_subscription_transition",
      startedAt: anchorStart,
      endsAt: anchorEnd,
      createdAt: anchorStart,
    });
    await profiles.insertMany([
      {
        _id: expiredProfileId,
        userId: expiredSeller,
        status: "approved",
        reviewedAt: now,
        vendorSubscription: { status: "active", currentPeriodEndAt: new Date(now.getTime() - 60_000) },
      },
      {
        _id: reminderProfileId,
        userId: reminderSeller,
        status: "approved",
        reviewedAt: now,
        vendorSubscription: { status: "active", currentPeriodEndAt: new Date(now.getTime() + 7.5 * 24 * 60 * 60 * 1000) },
      },
      {
        _id: transitionProfileId,
        userId: transitionSeller,
        status: "approved",
        reviewedAt: new Date(anchorStart.getTime() - 60_000),
        vendorSubscription: { status: "pending" },
      },
    ]);
    await products.insertMany([
      { sellerId: expiredSeller, status: "active", name: "Synthetic active listing" },
      { sellerId: expiredSeller, status: "inactive", name: "Synthetic already inactive listing" },
    ]);

    const response = await fetch(cronUrl, {
      method: "POST",
      headers: { authorization: "Bearer " + process.env.CRON_SECRET },
      cache: "no-store",
    });
    const payload = await response.json();
    assert.equal(response.status, 200, "authorized cron request should succeed");
    assert.equal(payload.ok, true);
    assert.equal(payload.profilesExpired, 1, "only the expired synthetic seller should transition to expired");
    assert.equal(payload.listingsDeactivated, 1, "only active listings should be deactivated");
    assert.equal(payload.transitionInitialized, 1, "the legacy seller should receive the anchored transition period");
    assert.equal(payload.remindersSent, 0, "reminder without a matching user/email should not count as sent");

    const expired = await profiles.findOne({ _id: expiredProfileId });
    assert.equal(expired?.vendorSubscription?.status, "expired");
    const activeListing = await products.findOne({ sellerId: expiredSeller, name: "Synthetic active listing" });
    const inactiveListing = await products.findOne({ sellerId: expiredSeller, name: "Synthetic already inactive listing" });
    assert.equal(activeListing?.status, "inactive");
    assert.ok(activeListing?.subscriptionDeactivatedAt instanceof Date);
    assert.equal(inactiveListing?.subscriptionDeactivatedAt, undefined, "pre-existing inactive listings must not be tagged as subscription-deactivated");
    assert.equal(await audit.countDocuments({ action: "vendor_subscription_expired", targetId: expiredSeller }), 1);

    const reminder = await profiles.findOne({ _id: reminderProfileId });
    assert.equal(reminder?.vendorSubscription?.renewalReminderSentForEndAt, undefined, "failed reminder must not be marked sent");
    assert.equal(reminder?.vendorSubscription?.renewalReminderClaimedForEndAt, undefined, "failed reminder must release its claim");
    assert.equal(reminder?.vendorSubscription?.renewalReminderClaimedAt, undefined, "failed reminder must clear claim timestamp");

    const transitioned = await profiles.findOne({ _id: transitionProfileId });
    assert.equal(transitioned?.vendorSubscription?.transitionPeriodApplied, true);
    assert.equal(transitioned?.vendorSubscription?.status, "active");
    assert.equal(transitioned?.vendorSubscription?.currentPeriodEndAt?.getTime(), anchorEnd.getTime());

    const anchorAfterFirstRun = await settings.findOne({ _id: "vendor_subscription_transition" });
    const secondResponse = await fetch(cronUrl, {
      method: "POST",
      headers: { authorization: "Bearer " + process.env.CRON_SECRET },
      cache: "no-store",
    });
    assert.equal(secondResponse.status, 200);
    const secondPayload = await secondResponse.json();
    assert.equal(secondPayload.transitionInitialized, 0, "transition should not be re-applied on subsequent cron runs");
    assert.equal(secondPayload.profilesExpired, 0, "expired profile should not be expired twice");
    const anchorAfterSecondRun = await settings.findOne({ _id: "vendor_subscription_transition" });
    assert.equal(anchorAfterSecondRun?.startedAt?.getTime(), anchorAfterFirstRun?.startedAt?.getTime());
    assert.equal(anchorAfterSecondRun?.endsAt?.getTime(), anchorAfterFirstRun?.endsAt?.getTime());
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close().catch(() => {});
  }
});
