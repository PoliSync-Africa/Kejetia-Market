import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("Vendor Centre uses direct-deal language and separates historical order records", () => {
  const page = read("../src/app/seller/page.tsx");
  assert.match(page, /<span>Past orders<\/span><strong>\{sellerOrdersPagination\?\.totalItems \?\? sellerOrders\.length\}<\/strong><small>Existing recorded orders for your products<\/small>/);
  assert.match(page, /Enquiries &amp; direct deals/);
  assert.match(page, /View enquiries &amp; orders/);
  assert.match(page, /No past orders recorded\. New buyer deals happen directly via Call, WhatsApp, or Messages and can be logged in Direct Deals\./);
  assert.doesNotMatch(page, /Orders &amp; fulfilment|No vendor orders yet|same five-step registration experience/);
});

test("Payouts page explains that direct deals do not create Kejetia payouts", () => {
  const page = read("../src/app/seller/payouts/page.tsx");
  assert.match(page, /historical platform-recorded order payouts only/);
  assert.match(page, /New deals agreed through Call, WhatsApp, or Messages are paid directly between you and the customer/);
  assert.match(page, /do not create a Kejetia payout/);
});

test("Vendor guide reflects the one-account model and current shop subscription prices", () => {
  const guide = read("../src/app/seller-guide/page.tsx");
  assert.match(guide, /Personal listings can be submitted with one Kejetia account without a shop profile or vendor subscription/);
  assert.match(guide, /GH₵100 monthly or GH₵1,050 yearly/);
  assert.match(guide, /A Ghana Card, payout account and separate vendor login are not required/);
});
