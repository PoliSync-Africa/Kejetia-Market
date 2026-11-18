import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function source(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

test("checkout callback routes Flutterwave redirects to Flutterwave verification", () => {
  const callback = source("../src/app/checkout/callback/page.tsx");
  assert.match(callback, /params\.get\("provider"\) === "flutterwave"/);
  assert.match(callback, /"\/api\/payments\/flutterwave\/verify"/);
  assert.match(callback, /"\/api\/payments\/paystack\/verify"/);
});

test("Flutterwave initialization resumes an existing valid checkout URL without creating another session", () => {
  const initialize = source("../src/app/api/payments/flutterwave/initialize/route.ts");
  assert.match(initialize, /const existingCheckoutUrl = order\.payment\?\.authorizationUrl/);
  assert.match(initialize, /isFlutterwaveCheckoutUrl\(existingCheckoutUrl\)/);
  assert.match(initialize, /reference: existingReference/);
  assert.match(initialize, /checkoutUrl: existingCheckoutUrl/);
  assert.match(initialize, /resumed: true/);
  assert.match(initialize, /The existing checkout session needs support review/);
});

test("Flutterwave initialization only reclaims stale references when no checkout URL was issued", () => {
  const initialize = source("../src/app/api/payments/flutterwave/initialize/route.ts");
  assert.match(initialize, /15 \* 60 \* 1000/);
  assert.match(initialize, /order\.payment\?\.provider === "flutterwave"/);
  assert.match(initialize, /!order\.payment\?\.authorizationUrl/);
  assert.match(initialize, /"payment\.initializationStartedAt": \{ \$lte: staleBefore \}/);
  assert.match(initialize, /"payment\.authorizationUrl": \{ \$exists: false \}/);
  assert.match(initialize, /referenceAlreadyClaimed/);
});

test("Flutterwave validates order totals and customer email before reclaiming a stale reference", () => {
  const initialize = source("../src/app/api/payments/flutterwave/initialize/route.ts");
  const totalsValidation = initialize.indexOf("if (!Number.isFinite(platformFee)");
  const emailValidation = initialize.indexOf("if (!email || email.length > 254");
  const staleReferenceReclaim = initialize.indexOf('const reclaimed = await db.collection("orders").updateOne(');

  assert.notEqual(totalsValidation, -1, "order total and platform fee validation must exist");
  assert.notEqual(emailValidation, -1, "customer email validation must exist");
  assert.notEqual(staleReferenceReclaim, -1, "the conditional stale-reference reclaim must exist");
  assert.ok(totalsValidation < staleReferenceReclaim,
    "invalid order totals must not reset the payment initialization timestamp");
  assert.ok(emailValidation < staleReferenceReclaim,
    "invalid customer email must not reclaim or replace a payment reference");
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
