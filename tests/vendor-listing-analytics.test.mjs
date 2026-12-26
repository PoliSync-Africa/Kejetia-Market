import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  normalizeListingMetricEvent,
  utcDayStart,
  makeListingDedupKey,
} from "../src/lib/vendor-listing-analytics.ts";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("listing metric events accept only the four supported channels", () => {
  assert.deepEqual(
    ["view", "call", "whatsapp", "message"].map(normalizeListingMetricEvent),
    ["views", "callClicks", "whatsappClicks", "messageClicks"],
  );
  for (const invalid of ["page_view", "contact_click", "purchase", "VIEW", "", null, 3]) {
    assert.equal(normalizeListingMetricEvent(invalid), null);
  }
});

test("listing metric days are UTC midnight boundaries", () => {
  assert.equal(utcDayStart(new Date("2026-12-26T23:59:59.999Z")).toISOString(), "2026-12-26T00:00:00.000Z");
  assert.equal(utcDayStart(new Date("2026-12-27T00:00:00.000Z")).toISOString(), "2026-12-27T00:00:00.000Z");
});

test("deduplication key is stable for the same visitor, listing and action without exposing inputs", () => {
  const first = makeListingDedupKey("visitor-hash", "507f1f77bcf86cd799439011", "call");
  assert.equal(first, makeListingDedupKey("visitor-hash", "507f1f77bcf86cd799439011", "call"));
  assert.notEqual(first, makeListingDedupKey("visitor-hash", "507f1f77bcf86cd799439011", "whatsapp"));
  assert.notEqual(first, makeListingDedupKey("other-visitor-hash", "507f1f77bcf86cd799439011", "call"));
  assert.doesNotMatch(first, /visitor-hash|507f1f77bcf86cd799439011|call/);
});

test("listing event endpoint validates consent, active product ownership, private paths and never stores contact details", async () => {
  const route = await source("../src/app/api/analytics/listing-event/route.ts");
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /normalizeAnalyticsPublicPath/);
  assert.match(route, /status: "active"/);
  assert.match(route, /rawPathParts\[1\] !== product\.slug/);
  assert.match(route, /sellerId/);
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /makeListingDedupKey/);
  assert.match(route, /createdAt: \{ \$lte: cutoff \}/);
  assert.match(route, /vendor_listing_daily_metrics/);
  assert.match(route, /vendor_listing_metric_dedup/);
  assert.match(route, /role: \{ \$in: \["buyer", "seller"\] \}, sellerStatus: "approved"/);
  assert.match(route, /seller_profiles/);
  assert.match(route, /vendorSubscription/);
  assert.doesNotMatch(route, /marketplace_analytics_events/);
  assert.doesNotMatch(route, /body\.sellerId/);
  assert.doesNotMatch(route, /phoneNumber|whatsappUrl|messageText|buyerId/);
  const metrics = await source("../src/lib/vendor-listing-analytics.ts");
  assert.match(metrics, /vendor_listing_metrics_seller_day/);
  assert.match(metrics, /vendor_listing_metrics_product_day_unique/);
  assert.match(metrics, /ttl_vendor_listing_metrics_400d/);
  assert.match(metrics, /ttl_vendor_listing_metric_dedup_10m/);
});

test("public product and homepage contact controls identify listing and channel without sending destinations", async () => {
  const page = await source("../src/app/product/[slug]/page.tsx");
  const home = await source("../src/app/HomePageClient.tsx");
  assert.match(page, /data-product-id=\{product\._id\.toString\(\)\}/);
  assert.match(page, /data-contact-channel="call"/);
  assert.match(page, /data-contact-channel="whatsapp"/);
  assert.match(page, /data-contact-channel="message"/);
  assert.match(home, /data-product-id=\{detail\.id\} data-contact-channel="call"/);
  assert.match(home, /data-product-id=\{detail\.id\} data-contact-channel="whatsapp"/);
  assert.match(home, /data-product-id=\{detail\.id\} data-contact-channel="message"/);
});

test("vendor analytics returns seller-scoped lead periods and renders listing insights before past paid orders", async () => {
  const route = await source("../src/app/api/seller/analytics/route.ts");
  const analyticsPage = await source("../src/app/seller/analytics/page.tsx");
  const vendorCentre = await source("../src/app/seller/page.tsx");
  const cards = await source("../src/components/VendorListingInsights.tsx");
  assert.doesNotMatch(route, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.match(route, /getVendorListingLeads\(db, sellerId, sellerIds\)/);
  const leadsRoute = await source("../src/app/api/seller/analytics/leads/route.ts");
  const helper = await source("../src/lib/vendor-listing-analytics.ts");
  assert.doesNotMatch(leadsRoute, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.match(helper, /sellerId, day: \{ \$gte: from, \$lte: today \}/);
  assert.match(helper, /periods: \{ "7d": leads7d, "30d": leads30d, "90d": leads90d \}/);
  assert.match(helper, /contactRate:/);
  assert.match(analyticsPage, /Consented views &amp; contacts/);
  assert.match(analyticsPage, /Past paid orders/);
  assert.match(analyticsPage, /Views, no contacts yet/);
  assert.match(vendorCentre, /VendorListingInsights id="vendor-listing-insights-home-title" enabled=\{sellerStatus === "approved" && activeWorkspaceSection === "home"\}/);
  assert.match(vendorCentre, /VendorListingInsights id="vendor-listing-insights-insights-title" enabled=\{sellerStatus === "approved" && activeWorkspaceSection === "insights"\}/);
  assert.match(cards, /Only visitors who consent to analytics are counted/);
  assert.match(cards, /api\/seller\/analytics\/leads/);
});
