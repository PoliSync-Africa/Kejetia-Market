import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const panel = read("../src/components/VendorSubscriptionPanel.tsx");
const sellerPage = read("../src/app/seller/page.tsx");
const subscriptionPage = read("../src/app/seller/subscription/page.tsx");
const callbackPage = read("../src/app/seller/subscription/callback/page.tsx");

test("free-trial action opens the real Vendor Centre listing section, never a missing route", () => {
  assert.doesNotMatch(panel, /href=["']\/seller\/listings["']/);
  assert.match(panel, /status\?\.status === "awaiting_first_listing"/);
  assert.match(panel, /status\?\.status === "trial" && plan === "trial"/);
  assert.match(panel, /href=["']\/seller\?section=listings["']/);
  assert.match(panel, /Add your first listing/);
  assert.match(sellerPage, /new URLSearchParams\(window\.location\.search\)\.get\(["']section["']\)/);
  assert.match(sellerPage, /setActiveWorkspaceSection\(["']listings["']\)/);
  assert.match(sellerPage, /id="vendor-section-listings"/);
});

test("subscription management and Paystack callback remain on implemented routes", () => {
  assert.match(subscriptionPage, /VendorSubscriptionPanel/);
  assert.match(callbackPage, /\/api\/seller\/subscription\/verify/);
  assert.match(callbackPage, /href="\/seller"/);
  assert.match(panel, /\/api\/seller\/subscription\/status/);
  assert.match(panel, /\/api\/seller\/subscription\/initialize/);
  assert.match(panel, /\/api\/seller\/subscription\/verify/);
});
