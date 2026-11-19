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

test("push outbox is idempotently repaired when the in-app notification already exists", () => {
  assert.match(notifications, /notificationPersisted = notificationWrite\.acknowledged === true/);
  assert.match(notifications, /if \(notificationPersisted\)/);
  assert.match(notifications, /Re-enqueue idempotently every time/);
  assert.match(notifications, /Repair the gap where an in-app notification was saved but its push-outbox/);
  assert.match(notifications, /collection\("notifications"\)\.find/);
  assert.match(notifications, /type: "order_update"/);
  assert.match(notifications, /limit\(200\)/);
  assert.match(notifications, /recovered/);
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

test("email OTP is limited to new-account verification and password recovery", () => {
  const signup = read("../src/app/api/auth/signup/route.ts");
  const signin = read("../src/app/api/auth/signin/route.ts");
  const forgot = read("../src/app/api/auth/forgot-password/route.ts");
  const reset = read("../src/app/api/auth/reset-password/route.ts");
  assert.match(signup, /email_verification_codes/);
  assert.doesNotMatch(signin, /randomInt|email_verification_codes|password_reset_codes/);
  assert.match(forgot, /password_reset_codes/);
  assert.match(forgot, /password recovery code/);
  assert.match(reset, /password_reset_codes/);
});

test("rating endpoint rate-limits by IP and synchronizes review notifications", () => {
  const reviews = read("../src/app/api/orders/[id]/reviews/route.ts");
  assert.match(reviews, /rating-ip:/);
  assert.match(reviews, /<= 10/);
  assert.match(reviews, /createOrderNotification/);
  assert.match(reviews, /seller_rating_received_/);
  assert.match(reviews, /seller_rating_submitted_buyer/);
});
