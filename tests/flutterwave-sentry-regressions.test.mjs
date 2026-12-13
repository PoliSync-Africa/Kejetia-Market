import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

function source(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

test("buyer checkout callback page is removed while historical payment verification stays available", () => {
  assert.equal(existsSync(new URL("../src/app/checkout/callback/page.tsx", import.meta.url)), false);
  assert.ok(existsSync(new URL("../src/app/api/payments/flutterwave/verify/route.ts", import.meta.url)));
  assert.ok(existsSync(new URL("../src/app/api/payments/paystack/verify/route.ts", import.meta.url)));
});

test("Flutterwave buyer checkout initialization is disabled", () => {
  const initialize = source("../src/app/api/payments/flutterwave/initialize/route.ts");
  assert.match(initialize, /status:\s*410/);
  assert.match(initialize, /Contact the seller directly/i);
  assert.doesNotMatch(initialize, /api\.flutterwave\.com\/v3\/payments/);
});
test("disabled Flutterwave initialization does not mutate legacy payment references", () => {
  const initialize = source("../src/app/api/payments/flutterwave/initialize/route.ts");
  assert.match(initialize, /status:\s*410/);
  assert.doesNotMatch(initialize, /collection\("orders"\)\.updateOne|payment\.initializationStartedAt/);
});
test("Flutterwave historical verification remains available after buyer checkout is retired", () => {
  const initialize = source("../src/app/api/payments/flutterwave/initialize/route.ts");
  const verify = source("../src/app/api/payments/flutterwave/verify/route.ts");
  assert.match(initialize, /status:\s*410/);
  assert.match(verify, /FLW_SECRET_KEY/);
  assert.match(verify, /tx_ref/);
  assert.match(verify, /verifiedAmount/);
});
test("Flutterwave webhook requests provider retries for transient verification failures", () => {
  const webhook = source("../src/app/api/payments/flutterwave/webhook/route.ts");
  const transientGuard = webhook.indexOf("verifyResponse.status >= 500");
  const reconciliation = webhook.indexOf("flutterwave_webhook_transaction_verification_failed");
  assert.notEqual(transientGuard, -1);
  assert.ok(transientGuard < reconciliation, "transient failures must return before terminal reconciliation");
  assert.match(webhook, /new NextResponse\("Transaction verification temporarily unavailable", \{ status: 503 \}\)/);
});


test("unpaid-order expiration verifies Flutterwave references and applies the correct provider", () => {
  const cron = source("../src/app/api/cron/expire-unpaid-orders/route.ts");
  assert.match(cron, /provider === "flutterwave"/);
  assert.match(cron, /verify_by_reference\?tx_ref=/);
  assert.match(cron, /providerResult\.provider/);
  assert.match(cron, /unsupported_payment_provider/);
});

test("buyer cancellation only releases Flutterwave inventory after provider confirms terminal failure", () => {
  const cancel = source("../src/app/api/orders/[id]/cancel/route.ts");
  assert.match(cancel, /hasDefinitivelyFailedFlutterwavePayment/);
  assert.match(cancel, /verify_by_reference\?tx_ref=/);
  assert.match(cancel, /safeFlutterwaveCancellation/);
  assert.match(cancel, /payment\.reference/);
  assert.match(cancel, /inventory remains reserved/);
});

test("unpaid-order expiry retries manual-review orders after a cooldown without batch starvation", () => {
  const cron = source("../src/app/api/cron/expire-unpaid-orders/route.ts");
  const queryStart = cron.indexOf(".find({");
  const queryEnd = cron.indexOf(".sort({ createdAt: 1 })", queryStart);
  assert.notEqual(queryStart, -1, "expiry candidate query must exist");
  assert.notEqual(queryEnd, -1, "expiry candidate query must have a bounded ordering");
  const candidateQuery = cron.slice(queryStart, queryEnd);
  assert.match(candidateQuery, /"payment\.expiryReviewRequired": \{ \$ne: true \}/);
  assert.match(candidateQuery, /"payment\.expiryReviewRetryAfter": \{ \$lte: new Date\(\) \}/);
  assert.match(candidateQuery, /"payment\.expiryReviewRetryAfter": \{ \$exists: false \}/,
    "legacy review markers without a retry timestamp must be eligible for reconciliation");
  assert.doesNotMatch(candidateQuery, /"payment\.provider": "flutterwave"/,
    "Flutterwave must not bypass the same bounded-batch rules");
  assert.match(cron, /"payment\.expiryReviewRetryAfter": new Date\(Date\.now\(\) \+ 6 \* 60 \* 60 \* 1000\)/);
  assert.match(cron, /\$inc: \{ "payment\.expiryReviewAttempts": 1 \}/);
});
