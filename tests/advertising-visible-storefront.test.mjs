import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const activeApi = await readFile(new URL("../src/app/api/advertising/active/route.ts", import.meta.url), "utf8");
const eventsApi = await readFile(new URL("../src/app/api/advertising/events/route.ts", import.meta.url), "utf8");
const premiumCss = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

test("approved paid campaigns render in the visible storefront before the hidden legacy shell", () => {
  const liveSection = home.indexOf('aria-label="Sponsored campaigns"');
  const hiddenShell = home.indexOf("{false && (");
  assert.ok(liveSection >= 0 && hiddenShell > liveSection, "live sponsored placements must render outside the hidden legacy storefront shell");
  assert.match(home, /className="kejetia-live-ad-campaigns"/, "live ad container must avoid legacy homepage-campaign-layout hide selectors");
  assert.match(premiumCss, /\.storefront-rebuild-v1 > \.kejetia-live-ad-campaigns\s*\{[\s\S]*?display: flex !important/, "live ad container must have an explicit visible layout rule");
  assert.match(home, /activeAdCampaigns\.filter\(ad => ad\.placement === "top_strip" && ad\.creativeText\.trim\(\)\)/, "top-strip text campaigns should show inside the top announcement bar");
  assert.match(home, /liveSpotlightAds = activeAdCampaigns\.filter\(c => c\.placement === "homepage_spotlight" && c\.creativeUrl\)/);
  assert.match(home, /livePremiumAds = activeAdCampaigns\.filter\(c => \["festival_takeover", "brand_store"\]\.includes\(c\.placement\) && c\.creativeUrl\)/);
  assert.match(home, /liveSponsoredProductAds = activeAdCampaigns\.filter\(c => \["sponsored_product", "category_feature"\]\.includes\(c\.placement\) && c\.creativeUrl\)/);
  assert.match(home, /liveCouponAds = activeAdCampaigns\.filter\(c => c\.placement === "deals_coupon"/);
  assert.match(home, /liveVideoAds = activeAdCampaigns\.filter\(c => c\.placement === "dedicated_video"/);
  assert.match(home, /<AdvertisingTrackedLink key=\{`sponsored-\$\{ad\.id\}`\}[\s\S]*?<AnimatedAnnouncementText text=\{ad\.creativeText\.trim\(\)\} animation=\{ad\.textAnimation\}/, "top-strip campaigns show as tracked, text-only announcements with optional text animation");
  assert.match(home, /Sponsored products and category features/);
  assert.match(home, /Sponsored deals and coupons/);
  assert.match(home, /Sponsored video campaigns/);
  assert.match(home, /AdvertisingTrackedLink key=\{ad\.id\} href=\{adDestination\(ad\)\} campaignId=\{ad\.id\}/, "promotions follow the action the advertiser chose");
  assert.match(home, /adDestination = \(ad: typeof activeAdCampaigns\[number\]\) => safeAdActionHref\(ad\.ctaHref\) \|\| safeAdDestination\(ad\.destinationUrl\)/);
});

test("public advertising feed only returns approved, paid or explicitly comped campaigns within their flight window", () => {
  // A confirmed payment stores "active" or "scheduled"; a free promotion stays "approved". Both must show and be measured.
  assert.match(activeApi, /status: \{ \$in: \[\.\.\.LIVE_AD_STATUSES\] \}/);
  assert.match(eventsApi, /status: \{ \$in: \[\.\.\.LIVE_AD_STATUSES\] \}/, "tracking must accept the same statuses as the public feed");
  assert.match(activeApi, /billingStatus: \{ \$in: \["paid", "admin_comped"\] \}/);
  assert.match(activeApi, /pricingApprovedAt: \{ \$exists: true, \$ne: null \}/);
  assert.match(activeApi, /startAt: \{ \$lte: now \}/);
  assert.match(activeApi, /endAt: \{ \$gt: now \}/);
});
