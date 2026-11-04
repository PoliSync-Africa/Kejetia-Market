import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const paystackVerify = read("../src/app/api/payments/paystack/verify/route.ts");
const paystackInitialize = read("../src/app/api/payments/paystack/initialize/route.ts");
const paystackWebhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const orders = read("../src/app/api/orders/route.ts");
const cart = read("../src/app/api/cart/route.ts");
const tracking = read("../src/app/api/orders/[id]/tracking/route.ts");
const expiry = read("../src/app/api/cron/expire-unpaid-orders/route.ts");
const expiryWorkflow = read("../.github/workflows/expire-unpaid-orders.yml");
const payments = read("../src/lib/payments.ts");
const marketplace = read("../src/lib/marketplace.ts");
const sellerPage = read("../src/app/seller/page.tsx");

test("seller inventory rejects empty stock or threshold before numeric conversion", () => {
  const emptyInputGuard = sellerPage.indexOf('if (edit.stock.trim() === "" || edit.threshold.trim() === "")');
  const stockConversion = sellerPage.indexOf("const stock = Number(edit.stock);");
  const thresholdConversion = sellerPage.indexOf("const lowStockThreshold = Number(edit.threshold);");

  assert.notEqual(emptyInputGuard, -1, "empty stock/threshold guard must exist");
  assert.ok(emptyInputGuard < stockConversion, "guard must run before stock conversion");
  assert.ok(emptyInputGuard < thresholdConversion, "guard must run before threshold conversion");
  assert.match(sellerPage.slice(emptyInputGuard, stockConversion), /Enter both stock quantity and low-stock alert threshold/);
  assert.equal(Number(""), 0, "documents why empty input must be rejected before Number conversion");
});

test("legacy Paystack references without initialization timestamps are verified before retry", () => {
  assert.match(paystackInitialize, /!Number\.isFinite\(startedAtMs\) \|\| Date\.now\(\) - startedAtMs > recoveryAgeMs/);
  assert.ok(paystackInitialize.includes("transaction/verify/${encodeURIComponent(existingReference)}"));
  assert.match(paystackInitialize, /terminalFailureConfirmed/);
  assert.match(paystackInitialize, /notFoundConfirmed/);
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

test("Flutterwave payment endpoints remain removed while Paystack is the supported provider", () => {
  assert.equal(existsSync(new URL("../src/app/api/payments/flutterwave/verify/route.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../src/app/api/payments/flutterwave/webhook/route.ts", import.meta.url)), false);
  assert.equal(existsSync(new URL("../src/app/api/payments/flutterwave/initialize/route.ts", import.meta.url)), false);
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
  assert.match(orders, /promotionWindowActive/);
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
  assert.match(expiry, /providerResult\.status !== "terminal_failure"/);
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
const checkoutPage = read("../src/app/checkout/page.tsx");
test("checkout prevents stale order summaries from being displayed or paid", () => {
  assert.ok(checkoutPage.includes("setSummary(null);"));
  assert.ok(checkoutPage.includes("setSummaryLoading(true);"));
  assert.ok(checkoutPage.includes("setSummaryOrderId(orderId);"));
  assert.ok(checkoutPage.includes("summaryOrderId === orderId"));
  assert.ok(checkoutPage.includes("summaryOrderId !== orderId"));
});

const campaignCreateRoute = read("../src/app/api/advertising/campaigns/route.ts");
const campaignEditRoute = read("../src/app/api/advertising/campaigns/[id]/route.ts");
const boundedRequestBody = read("../src/lib/request-body.ts");

test("campaign create and edit enforce request body limits while streaming", () => {
  for (const route of [campaignCreateRoute, campaignEditRoute]) {
    assert.match(route, /readJsonBodyLimited\(request, MAX_CAMPAIGN_REQUEST_BYTES\)/);
    assert.match(route, /parsedBody\.reason === "too_large"[\s\S]*?status: parsedBody\.reason === "too_large" \? 413 : 400/);
    assert.doesNotMatch(route, /request\.json\(\)/);
  }
  assert.match(boundedRequestBody, /content-length/);
  assert.match(boundedRequestBody, /totalBytes \+= value\.byteLength/);
  assert.match(boundedRequestBody, /totalBytes > maxBytes/);
  assert.match(boundedRequestBody, /reader\.cancel\(\)/);
  assert.match(boundedRequestBody, /JSON\.parse\(new TextDecoder\(\)\.decode\(bytes\)\)/);
});

test("campaign image data URL and decoded source retain independent size limits", () => {
  assert.match(campaignCreateRoute, /MAX_IMAGE_DATA_URL_CHARS/);
  assert.match(campaignEditRoute, /MAX_IMAGE_DATA_URL_CHARS/);
  const imageProcessing = read("../src/lib/image-processing.ts");
  assert.match(imageProcessing, /bytes\.length > MAX_IMAGE_UPLOAD_BYTES/);
  assert.match(imageProcessing, /normalizeImageBuffer\(input, preset\)/);
});
