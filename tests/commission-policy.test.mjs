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
const legal = read("../src/app/legal/LegalPageClient.tsx");
const terms = read("../src/app/terms/page.tsx");
const supportPolicy = read("../src/app/legal/support-policy/SupportPolicyClient.tsx");
const sellerPolicies = read("../src/app/seller-policies/page.tsx");
const sellerGuide = read("../src/app/legal/seller-guide/SellerGuideClient.tsx");
const payoutTests = read("../tests/seller-payout-accounting.test.mjs");

test("open marketplace disables new orders while preserving historical commission handling", () => {
  assert.match(payments, /DEFAULT_PLATFORM_FEE_BPS = 0/);
  assert.match(orders, /status:\s*410/);
  assert.doesNotMatch(orders, /platformFeeBps: DEFAULT_PLATFORM_FEE_BPS|calculateOrderPlatformFee/);
  assert.doesNotMatch(adminSettings, /platformFeePercent/);
  assert.doesNotMatch(financeOverview, /commissionBps|commissionRatePercent/);
  assert.match(financePage, /subscription-based/);
  assert.match(checkout, /no longer creates buyer orders or collects payment/);
  assert.match(payments, /const savedOrderFeeBps = order\.platformFeeBps == null \? Number\.NaN : Number\(order\.platformFeeBps\)/);
  assert.match(payments, /Number\.isSafeInteger\(savedRate\)/);
  assert.match(payoutTests, /preserves legacy order-level commission snapshots/);
});
test("subscription pricing and renewal policy are consistent across customer-facing documents", () => {
  for (const document of [readme, pricing, legal, terms, supportPolicy, sellerPolicies, sellerGuide]) {
    assert.ok(document.includes("GH₵100"), "monthly price must be disclosed");
    assert.ok(document.includes("GH₵1,050"), "yearly price must be disclosed");
    assert.ok(/30-day trial|30-day trial beginning|30-day trial from approval/.test(document), "trial policy must be disclosed");
    assert.ok(/no grace period|no grace period after expiry/i.test(document), "zero-day grace must be disclosed");
    assert.ok(/seven-day|Seven-day|seven day/i.test(document), "advance reminder must be disclosed");
  }
  assert.match(readme, /No per-sale platform commission/);
  assert.doesNotMatch(checkout, /5% platform commission/);
});
