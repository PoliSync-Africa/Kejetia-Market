import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = path => readFile(new URL(path, import.meta.url), "utf8");

test("advertising event ingestion requires consent, validates campaign eligibility, and deduplicates daily events", async () => {
  const route = await source("../src/app/api/advertising/events/route.ts");
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /typeof eventType !== "string"/);
  assert.match(route, /\["impression", "click"\]\.includes\(eventType\)/);
  assert.doesNotMatch(route, /includes\(String\(eventType\)\)/);
  assert.match(route, /ObjectId\.isValid\(campaignId\)/);
  assert.match(route, /status: \{ \$in: \[\.\.\.LIVE_AD_STATUSES\] \}/, "measure every promotion the public feed can show");
  assert.match(route, /if \(!expectedOrigin\)/);
  assert.match(route, /if \(!origin\)/);
  assert.match(route, /billingStatus: \{ \$in: \["paid", "admin_comped"\] \}/);
  assert.match(route, /pricingApprovedAt: \{ \$exists: true, \$ne: null \}/);
  assert.match(route, /startAt: \{ \$lte: now \}/);
  assert.match(route, /endAt: \{ \$gt: now \}/);
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /hashIdentifier\(visitorId\)/);
  assert.match(route, /\$setOnInsert/);
  assert.match(route, /visitorKey, day/);
  assert.match(route, /hashIdentifier\(\[campaign\._id\.toString\(\), eventType, visitorKey, day\]\.join\(":"\)\)/);
  assert.doesNotMatch(route, /hashIdentifier\(\[campaignId, String\(eventType\)/);
  assert.doesNotMatch(route, /x-forwarded-for|userAgent|document\.referrer/i);
});

test("campaign links measure visible impressions and clicks only with optional analytics consent", async () => {
  const component = await source("../src/components/AdvertisingTrackedLink.tsx");
  const client = await source("../src/lib/analytics-client.ts");
  assert.match(component, /IntersectionObserver/);
  assert.match(component, /intersectionRatio >= 0\.5/);
  assert.match(component, /kejetia-cookie-preferences-updated/);
  assert.match(component, /analyticsConsentGiven\(\)/);
  assert.match(component, /trackAdvertisingEvent\(campaignId, "impression"\)/);
  assert.match(component, /trackAdvertisingEvent\(campaignId, "click"\)/);
  assert.match(client, /export async function trackAdvertisingEvent/);
  assert.match(client, /if \(!consented\(\)\) return/);
  assert.match(client, /\/api\/advertising\/events/);
});

test("advertiser dashboard receives only its own campaign metrics and displays measurement basis", async () => {
  const campaigns = await source("../src/app/api/advertising/campaigns/route.ts");
  const page = await source("../src/app/advertise/AdvertiseClient.tsx");
  assert.match(campaigns, /find\(\{ advertiserUserId: user\._id \}\)/);
  assert.match(campaigns, /advertising_campaign_events/);
  assert.match(campaigns, /metricBasis: "consented unique visitors per UTC day"/);
  assert.match(page, /Performance: \{c\.performance\.impressions\} impressions/);
  assert.match(page, /valid clicks/);
  assert.match(page, /CTR/);
});

test("Super Admin performance totals are aggregated from measured events and conversions remain explicitly unavailable", async () => {
  const route = await source("../src/app/api/super-admin/advertising/route.ts");
  const dashboard = await source("../src/app/super-admin/advertising/AdvertisingControlCentre.tsx");
  assert.match(route, /advertising_campaign_events/);
  assert.match(route, /performanceImpressions/);
  assert.match(route, /performanceClicks/);
  assert.match(route, /conversions: null/);
  assert.match(route, /consented unique visitors per UTC day/);
  assert.match(dashboard, /Campaign performance/);
  assert.match(dashboard, /Conversions not instrumented/);
});

test("homepage paid campaign placements use the tracking link without changing their destinations", async () => {
  const home = await source("../src/app/HomePageClient.tsx");
  assert.match(home, /import AdvertisingTrackedLink from "@\/components\/AdvertisingTrackedLink"/);
  for (const expression of [
    /AdvertisingTrackedLink href=\{destination\(ad\)\} campaignId=\{ad\.id\}/,
    /AdvertisingTrackedLink href=\{destination\(spotlight\)\} campaignId=\{spotlight\.id\}/,
    /AdvertisingTrackedLink href=\{destination\(currentSponsoredAd\)\} campaignId=\{currentSponsoredAd\.id\}/,
    /AdvertisingTrackedLink href=\{destination\(currentVideoAd\)\} campaignId=\{currentVideoAd\.id\}/,
    /AdvertisingTrackedLink href=\{destination\(store\)\} campaignId=\{store\.id\}/,
    /AdvertisingTrackedLink href=\{destination\(campaign\)\} campaignId=\{campaign\.id\}/
  ]) assert.match(home, expression);
});
