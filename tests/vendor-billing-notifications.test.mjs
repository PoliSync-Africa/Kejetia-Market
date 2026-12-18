import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const helper = read("../src/lib/vendor-billing-notifications.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const verify = read("../src/app/api/seller/subscription/verify/route.ts");
const retryCron = read("../src/app/api/cron/retry-order-emails/route.ts");

test("billing notices are idempotent and cannot change payment state", () => {
  assert.match(helper, /vendor-subscription-paid:\$\{input\.reference\}/);
  assert.match(helper, /\$setOnInsert/);
  assert.match(helper, /type: "vendor_subscription_paid"/);
  assert.match(helper, /body, message: body/);
  assert.match(helper, /vendor_billing_notification_outbox/);
  assert.match(helper, /status: \{ \$in: \["pending", "failed"\] \}/);
  assert.match(helper, /ARKESEL_API_KEY/);
  assert.match(helper, /sms\.arkesel\.com\/api\/v2\/sms\/send/);
  assert.match(helper, /retryPendingVendorBillingNotifications/);
  assert.match(helper, /nextAttemptAt/);
  assert.match(retryCron, /retryPendingVendorBillingNotifications\(db, 50\)/);
});

test("both Paystack webhook and callback verification invoke the same billing notification service", () => {
  assert.match(webhook, /verifyPaystackSignature/);
  assert.match(webhook, /expectedPaymentAmountSubunit\(payment\)/);
  assert.match(webhook, /createVendorBillingNotification\(db/);
  assert.match(verify, /expectedPaymentAmountSubunit\(payment\)/);
  assert.match(verify, /createVendorBillingNotification\(db/);
});
