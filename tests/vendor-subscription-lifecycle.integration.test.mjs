import test from "node:test";
import { createHmac } from "node:crypto";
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
      { sellerId: transitionSeller, status: "inactive", subscriptionDeactivatedAt: anchorStart, name: "Legacy expiry-disabled listing" },
      { sellerId: transitionSeller, status: "suspended", subscriptionDeactivatedAt: anchorStart, name: "Legacy moderated suspended listing" },
      { sellerId: transitionSeller, status: "removed", subscriptionDeactivatedAt: anchorStart, name: "Legacy removed listing" },
      { sellerId: transitionSeller, status: "pending_review", subscriptionDeactivatedAt: anchorStart, name: "Legacy pending review listing" },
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

    const legacyRestored = await products.findOne({ sellerId: transitionSeller, name: "Legacy expiry-disabled listing" });
    assert.equal(legacyRestored?.status, "active", "legacy transition should restore a still-inactive listing explicitly marked by subscription expiry");
    assert.equal(legacyRestored?.subscriptionDeactivatedAt, undefined);
    for (const status of ["suspended", "removed", "pending_review"]) {
      const protectedListing = await products.findOne({ sellerId: transitionSeller, name: "Legacy " + (status === "suspended" ? "moderated suspended" : status === "pending_review" ? "pending review" : "removed") + " listing" });
      assert.equal(protectedListing?.status, status, "legacy transition must preserve moderation-controlled listing status");
      assert.ok(protectedListing?.subscriptionDeactivatedAt instanceof Date, "legacy transition must not clear marker on a protected listing");
    }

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


test("verified subscription webhook renews an expired seller and restores only expiry-disabled listings during a concurrent cron run", {
  skip: !enabled ? "Set RUN_VENDOR_SUBSCRIPTION_INTEGRATION=true for the isolated vendor subscription integration test." : false,
  timeout: 60_000,
}, async () => {
  assert.equal(dbName, "kejetia_vendor_subscription_test", "refusing to run outside the dedicated disposable vendor subscription database");
  const parsed = new URL(uri);
  assert.equal(parsed.protocol, "mongodb:");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname), "refusing to connect to remote MongoDB");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1", "application must be bound to loopback");
  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  assert.ok(paystackSecret, "test-only Paystack secret is required");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000, appName: "KejetiaVendorSubscriptionRenewalIntegrationTest" });
  await client.connect();
  const db = client.db(dbName);
  const profiles = db.collection("seller_profiles");
  const products = db.collection("products");
  const payments = db.collection("vendor_subscription_payments");
  const marker = new ObjectId().toHexString();
  const userId = new ObjectId();
  const reference = "vendor-sub-" + userId.toHexString() + "-" + marker;
  const profileId = new ObjectId();
  const now = new Date();
  const oldEnd = new Date(now.getTime() - 60_000);
  const cronUrl = new URL("/api/cron/expire-vendor-subscriptions", baseUrl);
  const webhookUrl = new URL("/api/payments/paystack/webhook", baseUrl);

  try {
    await db.dropDatabase();
    await profiles.insertOne({
      _id: profileId,
      userId,
      status: "approved",
      reviewedAt: new Date(now.getTime() - 60 * 86400000),
      vendorSubscription: { status: "active", plan: "monthly", currentPeriodEndAt: oldEnd }
    });
    await products.insertMany([
      { sellerId: userId.toHexString(), status: "inactive", subscriptionDeactivatedAt: oldEnd, name: "Expiry-disabled listing" },
      { sellerId: userId.toHexString(), status: "inactive", name: "Seller-disabled listing" }
    ]);
    await payments.insertOne({
      _id: new ObjectId(),
      userId,
      reference,
      provider: "paystack",
      plan: "monthly",
      amountSubunit: 10000,
      currency: "GHS",
      status: "pending",
      createdAt: now
    });

    const payload = {
      event: "charge.success",
      data: { reference, id: 99887766, status: "success", amount: 10000, currency: "GHS" }
    };
    const rawBody = JSON.stringify(payload);
    const signature = createHmac("sha512", paystackSecret).update(rawBody).digest("hex");
    const webhookRequest = () => fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json", "x-paystack-signature": signature },
      body: rawBody,
      cache: "no-store"
    });
    const cronRequest = () => fetch(cronUrl, {
      method: "POST",
      headers: { authorization: "Bearer " + process.env.CRON_SECRET },
      cache: "no-store"
    });

    const [webhookResponse, cronResponse] = await Promise.all([webhookRequest(), cronRequest()]);
    assert.equal(cronResponse.status, 200, "concurrent expiry cron should complete");
    const cronPayload = await cronResponse.json();
    assert.equal(cronPayload.ok, true);
    let finalWebhookResponse = webhookResponse;
    // A transient transaction conflict is expected to be retried by Paystack;
    // exercise that retry once so the final persisted state is authoritative.
    if (finalWebhookResponse.status === 503) finalWebhookResponse = await webhookRequest();
    assert.equal(finalWebhookResponse.status, 200, "verified webhook should apply renewal or succeed on retry");

    const profile = await profiles.findOne({ _id: profileId });
    assert.equal(profile?.vendorSubscription?.status, "active", "verified renewal must win over expiry in the final state");
    assert.ok(profile?.vendorSubscription?.currentPeriodEndAt instanceof Date);
    assert.ok(profile.vendorSubscription.currentPeriodEndAt > new Date());
    const restored = await products.findOne({ sellerId: userId.toHexString(), name: "Expiry-disabled listing" });
    const sellerDisabled = await products.findOne({ sellerId: userId.toHexString(), name: "Seller-disabled listing" });
    assert.equal(restored?.status, "active", "renewal should restore the listing marked as subscription-deactivated");
    assert.equal(restored?.subscriptionDeactivatedAt, undefined);
    assert.equal(sellerDisabled?.status, "inactive", "renewal must not restore a seller-disabled listing");
    assert.equal(sellerDisabled?.subscriptionDeactivatedAt, undefined);
    const payment = await payments.findOne({ reference, provider: "paystack" });
    assert.equal(payment?.status, "paid");
    assert.equal(await db.collection("admin_audit_log").countDocuments({ action: "vendor_subscription_payment_verified", targetId: userId }), 1);
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close().catch(() => {});
  }
});
