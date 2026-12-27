import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("public marketplace measurement runs without optional analytics consent or persistent visitor identifiers", async () => {
  const tracker = await read("../src/components/MarketplaceAnalyticsTracker.tsx");
  const client = await read("../src/lib/analytics-client.ts");
  assert.match(tracker, /trackAnonymousMarketplaceEvent/);
  assert.match(tracker, /trackAnonymousVendorListingEvent/);
  assert.ok(tracker.includes('lowerHref.includes("wa.me/")'));
  assert.ok(tracker.includes('lowerHref.includes("whatsapp.com/")'));
  assert.ok(tracker.includes('lowerHref.includes("/messages")'));
  assert.doesNotMatch(tracker, /readConsent|visitorId|sessionId/);
  assert.match(client, /\/api\/analytics\/anonymous-event/);
  assert.match(client, /\/api\/analytics\/anonymous-listing-event/);
  assert.equal((client.match(/credentials: "omit"/g) || []).length, 2);
});

test("anonymous listing analytics accepts only aggregate events and never requires a visitor key or cookie consent", async () => {
  const route = await read("../src/app/api/analytics/anonymous-listing-event/route.ts");
  assert.ok(route.includes("body.anonymous !== true"));
  assert.match(route, /normalizeListingMetricEvent/);
  assert.match(route, /normalizeAnalyticsPublicPath/);
  assert.match(route, /vendor_listing_daily_metrics/);
  assert.match(route, /const counter = normalizeListingMetricEvent\(body\.event\);/);
  const listingAnalytics = await read("../src/lib/vendor-listing-analytics.ts");
  assert.match(listingAnalytics, /Daily listing totals include consented and cookieless aggregate views and contact actions/);
  assert.match(route, /\$inc/);
  assert.doesNotMatch(route, /visitorId|visitorKey|sessionId|hashIdentifier|makeListingDedupKey/);
  assert.doesNotMatch(route, /body\.consent/);
});

test("anonymous site analytics accepts only safe public events and stores no visitor or session identifiers", async () => {
  const route = await read("../src/app/api/analytics/anonymous-event/route.ts");
  assert.ok(route.includes("body.anonymous !== true"));
  assert.match(route, /safeEventName/);
  assert.match(route, /normalizeAnalyticsPublicPath/);
  assert.match(route, /marketplace_analytics_events/);
  assert.match(route, /visitorKey: null/);
  assert.match(route, /sessionKey: null/);
  assert.doesNotMatch(route, /visitorId|sessionId|hashIdentifier/);
});

test("cookie preferences remain optional controls and do not gate anonymous aggregate analytics", async () => {
  const banner = await read("../src/components/CookieConsentBanner.tsx");
  const preferences = await read("../src/app/cookies/CookiesClient.tsx");
  assert.match(banner, /Manage preferences/);
  assert.match(preferences, /Allow analytics/);
  assert.match(preferences, /Allow advertising storage/);
  const tracker = await read("../src/components/MarketplaceAnalyticsTracker.tsx");
  assert.match(tracker, /trackAnonymousMarketplaceEvent/);
  assert.match(tracker, /trackAnonymousVendorListingEvent/);
});
