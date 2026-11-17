import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const payments = read("../src/lib/payments.ts");
const orders = read("../src/app/api/orders/route.ts");
const adminSettings = read("../src/app/api/admin/settings/route.ts");
const financeOverview = read("../src/app/api/admin/finance/overview/route.ts");
const financePage = read("../src/app/admin/finance/page.tsx");
const checkout = read("../src/app/checkout/page.tsx");
const readme = read("../README.md");
const pricing = read("../docs/KEJETIA_MARKET_PRICING.md");
const legal = read("../src/app/legal/page.tsx");
const terms = read("../src/app/terms/page.tsx");
const supportPolicy = read("../src/app/legal/support-policy/page.tsx");
const sellerPolicies = read("../src/app/seller-policies/page.tsx");
const sellerGuide = read("../src/app/legal/seller-guide/page.tsx");
const payoutTests = read("../tests/seller-payout-accounting.test.mjs");

const commissionPolicyDocuments = [
  readme,
  pricing,
  legal,
  terms,
  supportPolicy,
  sellerPolicies,
  sellerGuide,
];

test("new orders use the approved 5% commission as the central default", () => {
  assert.match(payments, /DEFAULT_PLATFORM_FEE_BPS = 500/);
  assert.match(orders, /platformFeeBps: DEFAULT_PLATFORM_FEE_BPS/);
  assert.match(orders, /calculateOrderPlatformFee/);
  assert.match(adminSettings, /platformFeePercent: DEFAULT_PLATFORM_FEE_BPS \/ 100/);
  assert.match(financeOverview, /commissionBps: DEFAULT_PLATFORM_FEE_BPS/);
  assert.match(financeOverview, /commissionRatePercent: DEFAULT_PLATFORM_FEE_BPS \/ 100/);
  assert.match(financePage, /data\.commissionBps \/ 100/);
  assert.match(checkout, /The 5% platform commission is deducted from seller proceeds/);
});

test("seller-facing and public policy copy consistently states 5% and rejects the retired rate", () => {
  assert.ok(readme.includes("standard marketplace commission is **5%"));
  assert.ok(pricing.includes("5% (500 basis points)"));
  assert.match(legal, /commission is 5% of eligible merchandise value on new successful orders/);
  assert.match(terms, /uniform marketplace commission is 5% of eligible merchandise value/);
  assert.match(supportPolicy, /uniform marketplace commission is 5% of eligible merchandise value/);
  assert.match(sellerPolicies, /uniform marketplace commission is 5% of eligible merchandise value/);
  assert.match(sellerGuide, /uniform marketplace commission is 5% of eligible merchandise value/);
  const retiredRate = ["3", "7", "%"].join("");
  const retiredBasisPoints = ["3", "7", "0"].join("") + " basis points";
  for (const document of commissionPolicyDocuments) {
    assert.ok(!document.includes(retiredRate), "retired rate must not appear in current policy documents");
    assert.ok(!document.includes(retiredBasisPoints), "retired basis-point rate must not appear in current policy documents");
  }
});

test("saved line/order rates still take precedence so existing orders are not repriced", () => {
  assert.match(payments, /const savedFallback = fallbackFeeBps == null \? DEFAULT_PLATFORM_FEE_BPS : Number\(fallbackFeeBps\)/);
  assert.match(payments, /const savedOrderFeeBps = order\.platformFeeBps == null \? Number\.NaN : Number\(order\.platformFeeBps\)/);
  assert.match(payments, /Number\.isSafeInteger\(savedRate\)/);
  assert.match(payoutTests, /preserves legacy order-level commission snapshots/);
});
