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
const payoutTests = read("../tests/seller-payout-accounting.test.mjs");

test("new orders use the approved 3.7% commission as the central default", () => {
  assert.match(payments, /DEFAULT_PLATFORM_FEE_BPS = 370/);
  assert.match(orders, /platformFeeBps: DEFAULT_PLATFORM_FEE_BPS/);
  assert.match(orders, /calculateOrderPlatformFee/);
  assert.match(adminSettings, /platformFeePercent: DEFAULT_PLATFORM_FEE_BPS \/ 100/);
  assert.match(financeOverview, /commissionBps: DEFAULT_PLATFORM_FEE_BPS/);
  assert.match(financeOverview, /commissionRatePercent: DEFAULT_PLATFORM_FEE_BPS \/ 100/);
  assert.match(financePage, /data\.commissionBps \/ 100/);
  assert.match(checkout, /The 3\.7% platform commission is deducted from seller proceeds/);
  assert.doesNotMatch(checkout, /The 5% platform commission is deducted from seller proceeds/);
});

test("seller-facing and public policy copy consistently states 3.7% on new orders", () => {
  assert.match(readme, /3\.7% of eligible seller merchandise proceeds/);
  assert.match(pricing, /3\.7% \(370 basis points\)/);
  assert.match(legal, /commission is 3\.7% of eligible merchandise value on new successful orders/);
  assert.doesNotMatch(readme, /standard marketplace commission is \*\*5%/);
  assert.doesNotMatch(pricing, /commission: \*\*5% \(500 basis points\)\*\*/);
  assert.doesNotMatch(legal, /uniform marketplace commission is 5% of eligible merchandise value/);
});

test("saved line/order rates still take precedence so existing orders are not repriced", () => {
  assert.match(payments, /const savedFallback = fallbackFeeBps == null \? DEFAULT_PLATFORM_FEE_BPS : Number\(fallbackFeeBps\)/);
  assert.match(payments, /const savedOrderFeeBps = order\.platformFeeBps == null \? Number\.NaN : Number\(order\.platformFeeBps\)/);
  assert.match(payments, /Number\.isSafeInteger\(savedRate\)/);
  assert.match(payoutTests, /preserves legacy order-level commission snapshots/);
});
