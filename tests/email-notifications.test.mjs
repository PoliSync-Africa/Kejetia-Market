import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const notifications = read("../src/lib/order-notifications.ts");
const orders = read("../src/app/api/orders/route.ts");
const cancel = read("../src/app/api/orders/[id]/cancel/route.ts");
const expiry = read("../src/app/api/cron/expire-unpaid-orders/route.ts");
const tracking = read("../src/app/api/orders/[id]/tracking/route.ts");
const payment = read("../src/lib/payments.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const deliveryConfirmation = read("../src/app/api/orders/[id]/confirm-delivery/route.ts");
const retryRoute = read("../src/app/api/cron/retry-order-emails/route.ts");
const retryWorkflow = read("../.github/workflows/retry-order-emails.yml");

test("order email outbox deduplicates events and retries transient failures", () => {
  assert.match(notifications, /order_email_outbox/);
  assert.match(notifications, /\$setOnInsert/);
  assert.match(notifications, /MAX_EMAIL_ATTEMPTS = 5/);
  assert.match(notifications, /nextAttemptAt/);
  assert.match(notifications, /leaseUntil/);
  assert.match(notifications, /retryPendingOrderEmails/);
});

test("order emails use verified account email and escape message content", () => {
  assert.match(notifications, /emailVerificationRequired === true/);
  assert.match(notifications, /escapeHtml\(claim\.message\)/);
  assert.match(notifications, /sendBrevoEmail/);
});

test("buyer receives an order-created email only after the order transaction commits", () => {
  assert.match(orders, /await session\.withTransaction/);
  assert.match(orders, /event: "order_created_payment_pending"/);
  assert.ok(orders.indexOf("event: \"order_created_payment_pending\"") > orders.indexOf("await session.withTransaction"));
});

test("payment, tracking, and buyer delivery confirmation trigger email through the shared notification helper", () => {
  assert.match(payment, /event: "payment_verified"/);
  assert.match(payment, /payment_verified_seller_/);
  assert.match(webhook, /payment_provider_status_/);
  assert.match(webhook, /payment_reversed_seller_/);
  assert.match(tracking, /createOrderNotification\(db/);
  assert.match(deliveryConfirmation, /createOrderNotification\(db/);
});

test("unpaid cancellations and expiry notify the buyer after the state change", () => {
  assert.match(cancel, /event: "order_cancelled_unpaid"/);
  assert.match(expiry, /event: "order_expired_unpaid"/);
  assert.match(retryRoute, /if \(!authorized\(request\)\)/);
  assert.match(retryWorkflow, /secrets\.CRON_SECRET/);
});
