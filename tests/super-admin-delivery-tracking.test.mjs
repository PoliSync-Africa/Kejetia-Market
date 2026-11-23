import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const page = read("../src/app/super-admin/delivery-tracking/page.tsx");
const panel = read("../src/app/super-admin/delivery-tracking/DeliveryTrackingPanel.tsx");
const api = read("../src/app/api/super-admin/delivery-tracking/route.ts");
const dashboard = read("../src/app/super-admin/page.tsx");
const onboard = read("../src/app/api/seller/onboard/route.ts");

test("delivery tracking workspace and API require an authenticated Super Admin with recent MFA", () => {
  assert.match(page, /getCurrentSuperAdmin\(\)/);
  assert.match(page, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(page, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fdelivery-tracking"\)/);
  assert.match(api, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(api, /status: 403/);
  assert.ok(
    api.indexOf('getCurrentSuperAdmin({ requireRecentMfa: true })') < api.indexOf("getDatabase()"),
    "the access check must run before database reads"
  );
  assert.match(api, /"Cache-Control": "no-store"/);
});

test("delivery records include order-level and seller-level tracking plus timestamped event history", () => {
  assert.match(api, /deliveryTracking/);
  assert.match(api, /sellerDeliveryTracking/);
  assert.match(api, /deliveryHistory/);
  assert.match(api, /sellerTrackingWithStatus/);
  assert.match(api, /createdAt: dateValue\(event\.createdAt\)/);
  assert.match(api, /slice\(0, 40\)/);
});

test("delivery tracking search, filters, and pagination are bounded and validated", () => {
  assert.match(api, /const MAX_PAGE_SIZE = 50/);
  assert.match(api, /STATUS_FILTERS = \["all", "not_recorded", "pending_delivery", "in_transit", "delivered", "needs_review"\]/);
  assert.match(api, /buildSearchFilter/);
  assert.match(api, /deliveryHistory\.senderName/);
  assert.match(api, /deliveryHistory\.vehicle/);
  assert.match(api, /shipping\.city/);
  assert.match(api, /Invalid pagination/);
  assert.match(api, /Invalid delivery status filter/);
  assert.match(panel, /aria-label="Delivery records pagination"/);
  assert.match(panel, /name="delivery-search"/);
});

test("suspicious delivery/payment combinations and recorded disputes are surfaced for review", () => {
  assert.match(api, /deliveryOnUnpaidOrder/);
  assert.match(api, /terminalWithDeliveryActivity/);
  assert.match(api, /needsReview: activeDispute \|\| deliveryOnUnpaidOrder \|\| terminalWithDeliveryActivity/);
  assert.match(api, /payment\.status/);
  assert.match(panel, /Needs review/);
  assert.match(panel, /Delivery recorded before paid status/);
  assert.match(panel, /Terminal order has delivery activity/);
});

test("the Super Admin dashboard links to the delivery tracking workspace without adding record-edit controls", () => {
  assert.match(dashboard, /href: "\/super-admin\/delivery-tracking"/);
  assert.match(dashboard, /Delivery tracking & records/);
  assert.match(panel, /Records are read-only to protect the audit trail/);
  assert.match(panel, /Delivery event history/);
  assert.match(panel, /does not invent or rewrite courier updates/);
});

test("seller onboarding supports all Ghana regions and validates optional GPS country", () => {
  assert.match(onboard, /verifyShopGpsLocation\(body\.shopGps\)/);
  assert.match(onboard, /normalizeRegionName\(region\)/);
  assert.match(onboard, /GHANA_SELLER_REGIONS/);
  assert.match(onboard, /country_code/);
  assert.match(onboard, /shopGps/);
  assert.doesNotMatch(onboard, /supportedRegionByCity/);
});
