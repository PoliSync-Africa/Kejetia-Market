import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOBILE_DESTINATIONS } from "../src/lib/mobile-navigation.mjs";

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
  assert.match(page, /This page is for historical platform-recorded order payouts only/);
  assert.match(page, /Kejetia does not hold a vendor balance or schedule a payout for these sales/);
  assert.match(page, /do not create a Kejetia payout/);
});

test("the merged Sell header shortcut preserves the existing mobile bottom navigation", () => {
  const home = read("../src/app/HomePageClient.tsx");
  assert.match(home, /sell-header-action/);
  assert.ok(home.includes('href="/sell"'));
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.label), ["Home", "Categories", "Wishlist", "Messages", "Account"]);
});

test("onboarding is an optional same-account flow and phone details remain contact-only", () => {
  const vendor = read("../src/app/seller/page.tsx");
  const onboarding = read("../src/app/seller/onboarding/page.tsx");
  assert.match(vendor, /Manage your listings, direct deals and insights from one place/);
  assert.doesNotMatch(vendor, /same six-step registration experience|same five-step registration experience/);
  assert.match(onboarding, /Phone numbers here are optional contact details/);
  assert.doesNotMatch(onboarding, /phone OTP is not required|no SMS verification is needed during registration/);
  assert.doesNotMatch(onboarding, /Verify your phone|Send phone verification code|Phone verification code/);
});
