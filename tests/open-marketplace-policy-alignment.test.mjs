import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const terms = read("../src/app/terms/page.tsx");
const sellerPolicies = read("../src/app/seller-policies/page.tsx");
const legal = read("../src/app/legal/LegalPageClient.tsx");
const quickGuide = read("../src/app/seller-guide/page.tsx");
const officialGuide = read("../src/app/legal/seller-guide/SellerGuideClient.tsx");
const subscriptionStatus = read("../src/app/api/seller/subscription/status/route.ts");
const publicProductApi = read("../src/app/api/products/route.ts");
const productDetailApi = read("../src/app/api/products/[id]/route.ts");
const commissionPolicy = read("../tests/commission-policy.test.mjs");

test("open marketplace policies permit direct buyer-seller payment and delivery", () => {
  for (const document of [terms, sellerPolicies, legal, quickGuide, officialGuide]) {
    assert.match(document, /open-marketplace|open marketplace|direct sale|direct sales|directly with the buyer|directly with the vendor|directly with the seller/i);
  }
  assert.match(terms, /does not verify direct payments/i);
  assert.match(sellerPolicies, /Direct buyer–seller contact and payment are expressly permitted/i);
  assert.match(legal, /does not collect those purchase funds/i);
  assert.match(quickGuide, /buyers pay you directly/i);
  assert.match(officialGuide, /does not verify direct transfers/i);
});

test("policies preserve historical transaction treatment without a live checkout flow", () => {
  for (const document of [terms, sellerPolicies, legal, quickGuide, officialGuide]) {
    assert.match(document, /legacy/i, "documents must explain the treatment of historical transactions");
  }
  assert.match(terms, /legacy transaction/i);
  assert.match(legal, /checkout settlement, refunds or disputes apply only/i);
  assert.equal(existsSync(new URL("../src/app/checkout/page.tsx", import.meta.url)), false);
});

test("policy alignment preserves subscription enforcement and historical commission records", () => {
  for (const document of [terms, sellerPolicies, legal, officialGuide]) {
    assert.match(document, /GH₵100/);
    assert.match(document, /GH₵1,050/);
    assert.match(document, /30-day trial/);
    assert.match(document, /no grace period/i);
    assert.match(document, /seven-day advance (?:renewal )?reminders?/i);
    assert.match(document, /historical (?:order and financial|financial|order and ledger) records remain unchanged/i);
  }
  assert.match(subscriptionStatus, /vendorSubscription|subscription/i);
  assert.match(publicProductApi, /vendorSubscription/);
  assert.match(productDetailApi, /vendorSubscription/);
  assert.match(commissionPolicy, /preserves legacy order-level commission snapshots/);
});

test("open marketplace policies do not categorically prohibit off-platform payment for direct listings", () => {
  assert.doesNotMatch(terms, /Never pay outside the checkout flow for a marketplace order/);
  assert.doesNotMatch(sellerPolicies, /Do not move marketplace orders off-platform, request direct payment to a personal account/);
});
