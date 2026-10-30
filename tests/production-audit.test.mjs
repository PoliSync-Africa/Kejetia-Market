import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const paystackVerify = read("../src/app/api/payments/paystack/verify/route.ts");
const paystackWebhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const flutterwaveVerify = read("../src/app/api/payments/flutterwave/verify/route.ts");
const flutterwaveWebhook = read("../src/app/api/payments/flutterwave/webhook/route.ts");
const flutterwaveInitialize = read("../src/app/api/payments/flutterwave/initialize/route.ts");
const orders = read("../src/app/api/orders/route.ts");
const cart = read("../src/app/api/cart/route.ts");
const tracking = read("../src/app/api/orders/[id]/tracking/route.ts");
const expiry = read("../src/app/api/cron/expire-unpaid-orders/route.ts");
const expiryWorkflow = read("../.github/workflows/expire-unpaid-orders.yml");
const payments = read("../src/lib/payments.ts");
const marketplace = read("../src/lib/marketplace.ts");
const estimates = read("../src/lib/order-estimates.ts");
const callback = read("../src/app/checkout/callback/page.tsx");
const orderPage = read("../src/app/orders/page.tsx");
const notificationsRoute = read("../src/app/api/notifications/route.ts");

test("Paystack verification and webhook require the exact provider reference", () => {
  assert.match(paystackVerify, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(paystackWebhook, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(paystackVerify, /Number\(data\.amount\)\s*!==\s*amountToSubunit\(expectedTotal\)/);
  assert.match(paystackWebhook, /Number\(data\.amount\)\s*!==\s*amountToSubunit\(expectedTotal\)/);
  assert.match(paystackVerify, /String\(data\.currency\)\.toUpperCase\(\)/);
  assert.match(paystackWebhook, /String\(data\.currency\)\.toUpperCase\(\)/);
});

test("Flutterwave payment endpoints are disabled", () => {
  assert.match(flutterwaveVerify, /status: 410/);
  assert.match(flutterwaveWebhook, /status: 410/);
  assert.match(flutterwaveInitialize, /status: 410/);
});

test("Paystack webhooks authenticate signatures and payment marking is state guarded", () => {
  assert.ok(paystackWebhook.includes("verifyPaystackSignature(rawBody"));
  assert.ok(payments.includes('status: "pending_payment"'));
  assert.ok(payments.includes("createIndex({ orderId: 1, type: 1 }, { unique: true"));
  assert.ok(payments.includes("DEFAULT_PLATFORM_FEE_BPS = 370"));
  assert.ok(payments.includes("calculateOrderPayableTotal"));
});

test("checkout uses a database transaction and conditional stock decrement", () => {
  assert.match(orders, /session\.withTransaction/);
  assert.match(orders, /stock:\s*\{\s*\$gte:\s*item\.quantity\s*\}/);
  assert.match(orders, /\$inc:\s*\{ stock: -item\.quantity \}/);
  assert.match(orders, /promotionActive/);
  assert.match(cart, /Authentication required/);
  assert.match(cart, /Not enough stock available/);
});

test("delivery tracking is seller-scoped and requires verified payment", () => {
  assert.match(tracking, /user\.role !== "seller"/);
  assert.match(tracking, /order\.items \|\| \[\]\)\.some\(\(item\) => item\.sellerId === sellerId\)/);
  assert.match(tracking, /order\.payment\?\.status !== "paid"/);
  assert.match(tracking, /DELIVERY_STATE_REGRESSION/);
});

test("unpaid expiry is scheduled and restores inventory transactionally", () => {
  assert.match(expiryWorkflow, /cron:\s*"\*\/15 \* \* \* \*"/);
  assert.match(expiryWorkflow, /secrets\.CRON_SECRET/);
  assert.match(expiryWorkflow, /Authorization: Bearer \$CRON_SECRET/);
  assert.match(expiry, /if \(!authorized\(request\)\)/);
  assert.match(expiry, /providerStatus !== "terminal_failure"/);
  assert.match(expiry, /session\.withTransaction/);
  assert.match(expiry, /restoreOrderInventory\(db, current\._id, session\)/);
  assert.match(marketplace, /inventoryRestored:\s*\{\s*\$ne:\s*true\s*\}/);
});

test("unpaid expiry count increments only after a successful transaction callback completes", () => {
  assert.match(expiry, /let expiredInCommittedTransaction = false/);
  assert.match(expiry, /expiredInCommittedTransaction = false;[\s\S]*?await restoreOrderInventory/);
  assert.match(expiry, /expiredInCommittedTransaction = true;\s*\}\);\s*\/\/ Count only after withTransaction resolves successfully[\s\S]*?if \(expiredInCommittedTransaction\) expired \+= 1;/);
  const callback = expiry.slice(expiry.indexOf("await session.withTransaction"), expiry.indexOf("// Count only after withTransaction resolves successfully"));
  assert.doesNotMatch(callback, /expired\s*\+=\s*1/);
});

test("Paystack webhook retries temporary provider verification failures", () => {
  assert.match(paystackWebhook, /catch\s*\{[\s\S]*?status:\s*503/);
  assert.match(paystackWebhook, /if \(!verifyResponse\.ok\)[\s\S]*?status:\s*503/);
  assert.match(paystackWebhook, /retryable:\s*true/);
  assert.doesNotMatch(paystackWebhook, /if \(!verifyResponse\.ok[\s\S]{0,300}return NextResponse\.json\(\{ ok: true \}\)/);
});

test("Paystack webhook quarantines verified events that cannot be safely matched to an order", () => {
  assert.match(paystackWebhook, /reason: "order_total_calculation_failed", status: "manual_review"/);
  assert.match(paystackWebhook, /reason: "verified_payment_reference_not_found", status: "manual_review"/);
  assert.match(paystackWebhook, /reason: "verified_payment_order_totals_mismatch", status: "manual_review"/);
  assert.match(paystackWebhook, /reason: "late_payment_after_order_cancellation", status: "manual_review"/);
});

test("verified payment persists an idempotent customer notification and conservative readiness window", () => {
  assert.match(payments, /estimateOrderReadyWindow\(paidAt\)/);
  assert.match(payments, /estimatedReadyWindow/);
  assert.match(payments, /customer_notifications/);
  assert.match(payments, /uniq_order_type_customer_notification/);
  assert.match(estimates, /addBusinessDays/);
  assert.match(estimates, /Africa\/Accra/);
  assert.match(estimates, /default_1_to_2_business_days/);
  assert.match(callback, /Estimated order-ready window/);
  assert.match(orderPage, /ESTIMATED ORDER READINESS/);
  assert.match(orderPage, /delivery timing is provided separately/);
});

test("payment verification returns the server-calculated readiness window", () => {
  assert.match(paystackVerify, /estimatedReadyWindow:\s*paymentResult\.estimatedReadyWindow/);
  assert.match(paystackVerify, /AbortSignal\.timeout\(10000\)/);
});


test("customer notifications API scopes reads and read receipts to the authenticated buyer", () => {
  assert.match(notificationsRoute, /getCurrentUser\(\)/);
  assert.match(notificationsRoute, /find\(\{ buyerId: user\._id \}\)/);
  assert.match(notificationsRoute, /_id: new ObjectId\(id\), buyerId: user\._id/);
  assert.match(notificationsRoute, /Cache-Control.*no-store/);
  assert.match(orderPage, /fetch\("\/api\/notifications"/);
  assert.match(orderPage, /markNotificationRead/);
  assert.match(orderPage, /Payment and preparation notices/);
});
