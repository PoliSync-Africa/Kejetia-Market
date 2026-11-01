import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const paystackVerify = read("../src/app/api/payments/paystack/verify/route.ts");
const paystackWebhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const advertiserInvite = read("../src/app/api/admin/advertising/invite/route.ts");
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


test("advertiser invitations use a configured canonical URL, never the request Host header", () => {
  assert.match(advertiserInvite, /process\.env\.NEXT_PUBLIC_SITE_URL \|\| process\.env\.NEXT_PUBLIC_APP_URL/);
  assert.match(advertiserInvite, /process\.env\.NODE_ENV === "production".*siteUrl\.protocol !== "https:"/s);
  assert.match(advertiserInvite, /new URL\("\/advertiser\/activate", siteUrl\.origin\)/);
  assert.doesNotMatch(advertiserInvite, /new URL\(request\.url\)\.origin/);
  assert.ok(advertiserInvite.indexOf("A valid canonical site URL must be configured") < advertiserInvite.indexOf('const db = await getDatabase()'));
});

test("Paystack verification and webhook require the exact provider reference", () => {
  assert.match(paystackVerify, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(paystackWebhook, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(paystackVerify, /verifiedAmount\s*!==\s*expectedAmount/);
  assert.match(paystackWebhook, /verifiedAmount\s*!==\s*expectedAmount/);
  assert.match(paystackVerify, /Number\.isSafeInteger\(expectedAmount\)/);
  assert.match(paystackWebhook, /Number\.isSafeInteger\(expectedAmount\)/);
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
  assert.match(tracking, /paymentStatus !== "paid" && !legacyPaidOrder/);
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