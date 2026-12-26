import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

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

test("shared Mall header provides a compact Sell shortcut without replacing the approved mobile bottom bar", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const frame = read("../src/app/marketplace-header-frame.css");
  const polish = read("../src/app/premium-interface-polish.css");
  const nav = read("../src/lib/mobile-navigation.mjs");
  assert.match(home, /className="header-action sell-header-action" aria-label="Sell on Kejetia"/);
  assert.match(home, /isAuthenticated \? "\/seller" : "\/account\?returnTo=%2Fseller&authReason=sell"/);
  assert.match(frame, /grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
  assert.match(polish, /\.sell-header-action[\s\S]*background:#F36F21/);
  assert.deepEqual(nav.MOBILE_DESTINATIONS.map(item => item.label), ["Home", "Categories", "Wishlist", "Messages", "Account"]);
});
