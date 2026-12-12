import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const ledger = await read("../src/lib/advertising-payment-ledger.ts");
const verify = await read("../src/app/api/advertising/payments/verify/route.ts");
const webhook = await read("../src/app/api/payments/paystack/webhook/route.ts");

test("advertising payment ledger is append-only and idempotent by provider reference", () => {
  assert.match(ledger, /collection\("advertising_billing_ledger"\)/);
  assert.match(ledger, /uniq_ad_billing_provider_reference/);
  assert.match(ledger, /uniq_ad_billing_provider_transaction/);
  assert.match(ledger, /\$setOnInsert: entry/);
  assert.doesNotMatch(ledger, /\$set:\s*\{[^}]*amountSubunit/s);
  for (const field of ["transactionId", "campaignId", "advertiserUserId", "amountSubunit", "currency", "verifiedAt"]) {
    assert.match(ledger, new RegExp(field));
  }
  assert.match(ledger, /ADVERTISING_PAYMENT_LEDGER_CONFLICT/);
  assert.match(ledger, /catch \(error\)/);
  assert.match(ledger, /error\.code === 11000/);
  assert.match(ledger, /if \(!isDuplicateKeyError\) throw error/);
  assert.match(ledger, /const persisted = await ledger\.findOne/);
});

test("advertiser verification writes the verified ledger before changing campaign billing state", () => {
  const ledgerWrite = verify.indexOf("recordAdvertisingPaymentLedger(db");
  const eligibilityBranch = verify.indexOf("if (!eligible)");
  assert.notEqual(ledgerWrite, -1);
  assert.ok(eligibilityBranch > ledgerWrite);
  assert.match(verify, /amountSubunit: verifiedAmount/);
  assert.match(verify, /currency: String\(data\.currency\)\.toUpperCase\(\)/);
  assert.match(verify, /advertising_billing_ledger_write_or_conflict/);
  assert.match(verify, /status: 503/);
});

test("Paystack advertising webhook reconciles ledger failures and requests provider retry", () => {
  const ledgerWrite = webhook.indexOf("recordAdvertisingPaymentLedger(db");
  const campaignEligibility = webhook.indexOf("const application = await db.collection(\"advertiser_applications\")", ledgerWrite);
  assert.notEqual(ledgerWrite, -1);
  assert.ok(campaignEligibility > ledgerWrite);
  assert.match(webhook, /amountSubunit: verifiedAmount/);
  assert.match(webhook, /advertising_billing_ledger_write_or_conflict/);
  assert.match(webhook, /Verified advertising payment requires ledger reconciliation/);
  assert.match(webhook, /status: 503/);
});


test("advertising verification records captured funds when campaign eligibility changes", () => {
  // A campaign becoming ineligible must not prevent verification of a captured payment.
  assert.equal(verify.includes('if (!["pending_review", "approved"].includes(campaign.status))'), false);
  assert.ok(verify.includes("Verify the provider transaction even if campaign eligibility changed after checkout"));
  assert.ok(verify.includes("status: campaign.status,\n        billingStatus: \"payment_pending\""));
  assert.ok(verify.includes("paid: true, manualReview: true"));
});
