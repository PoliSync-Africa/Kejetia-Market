import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("video ads advance after 15 seconds and recover from media errors or stalls", async () => {
  const source = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(source, /const advanceVideoAd = useCallback\(/);
  assert.match(source, /onError=\{advanceVideoAd\}/);
  assert.match(source, /onEnded=\{advanceVideoAd\}/);
  assert.match(source, /onStalled=\{advanceVideoAd\}/);
  assert.match(source, /onTimeUpdate=\{event => \{\s*if \(event\.currentTarget\.currentTime >= 15\) advanceVideoAd\(\);/);
  assert.match(source, /video\.currentTime = 15/);
  assert.match(source, /autoPlay[\s\S]*?muted[\s\S]*?playsInline[\s\S]*?preload="auto"[\s\S]*?controls/);
  assert.match(source, /campaign-ad-tag">Sponsored<\/span>/);
});

test("campaign creative feed accepts GIFs and Text Carousel can render them", async () => {
  const api = await readFile(new URL("../src/app/api/advertising/active/route.ts", import.meta.url), "utf8");
  const media = await readFile(new URL("../src/lib/campaign-media.ts", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(api, /webp\|jpg\|gif\|mp4\|webm/);
  assert.match(media, /webp\|jpg\|gif/);
  assert.match(home, /gif/);
});

test("announcement carousel uses orange with contrast-safe charcoal text", async () => {
  const css = await readFile(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
  assert.match(css, /--storefront-orange: #F36F21/);
  assert.match(css, /--storefront-charcoal: #202124/);
  assert.match(css, /market-announcement-lane-primary\s*\{[\s\S]*?background: var\(--storefront-orange\) !important;[\s\S]*?color: var\(--storefront-charcoal\) !important/);
  assert.match(css, /market-announcement-promo-copy small[\s\S]*?color: var\(--storefront-charcoal\) !important/);
});


test("premium campaign implementation remains preserved while the temporary homepage shell hides it", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const premiumCss = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const premiumPosition = home.indexOf('className="campaign-premium-deals"');
  const savingsPosition = home.indexOf('campaign-savings-banner');
  const productsPosition = home.indexOf('className="campaign-content-grid"');
  assert.ok(premiumPosition >= 0 && savingsPosition > premiumPosition && productsPosition > savingsPosition, "premium deals, savings banner, and products should follow the reference order");
  assert.match(home, /<MarketplaceHeader>[\s\S]*?<section className="fresh-home-hero" aria-label="Featured shopping collections">/, "the shared header and featured-collection carousel must remain visible in the temporary shell");
  assert.doesNotMatch(home, /\{false\s*&&\s*\(\s*<>\s*<h1 className="visually-hidden">Kejetia Market — Shop Smart, Save More<\/h1>/, "homepage campaign and listing content must not be hidden behind a false render guard");
  assert.match(home, /<section id="products" className="section container product-section">/, "the homepage product catalogue must remain rendered");
  assert.match(home, /<MarketplaceFooter\b/, "the homepage footer must remain present");
  assert.match(home, /<nav className="mobile-bottom-nav"/, "mobile account navigation must remain available");
  assert.doesNotMatch(home, /campaign-feature-grid/);
  assert.match(home, /campaign-premium-slot/);
  assert.match(home, /product-image-placeholder\.svg/);
  const premiumSection = home.slice(premiumPosition, savingsPosition);
  assert.doesNotMatch(premiumSection, /images\.unsplash\.com\/photo-(?:1600185365483|1584917865442|1505740420928|1511707171634|1523275335684)/,
    "premium promotional slots must not reuse category-menu placeholder photos");
  assert.match(home, /campaign-catalogue-fallback/);
  assert.match(home, /Discover Products/);
  assert.match(home, /campaign-premium-reference-grid/);
  assert.match(premiumCss, /@media \(max-width: 760px\)[\s\S]*?campaign-premium-reference-grid \.campaign-premium-tile:nth-child\(n\+2\)\s*\{\s*display: none !important;/, "mobile should show one premium card at a time");
  assert.match(home, /setPremiumPageIndex\(current => \(current \+ 1\) % premiumPageCount\), 7000\)/);
  assert.match(home, /Math\.ceil\(premiumAdCount \/ premiumCardsPerPage\)/);
  assert.match(home, /premiumAds\[slotIndex % premiumAds\.length\]/);
  assert.match(home, /Array\.from\(\{ length: premiumAds\.length > 0 \? Math\.min\(premiumCardsPerPage, premiumAds\.length\) : premiumCardsPerPage \}, \(_, slot\) => slot\)\.map\(slot =>/);
  assert.match(css, /\.campaign-premium-reference-grid \.campaign-premium-tile\{display:block;aspect-ratio:16\/9;min-height:0;max-height:258px;width:100%;border-radius:10px;\}/);
  assert.doesNotMatch(home, /aria-label="(?:Previous|Next) premium brand ads"/, "premium carousel should rotate automatically without buttons beneath the cards");
  assert.match(home, /campaign-sponsored-carousel/);
  assert.match(home, /campaign-spotlight-carousel/);
  assert.match(home, /setActiveAdIndex\(current => \(current \+ 1\) % spotlightCount\), 6500\)/);
  assert.match(home, /aria-label="Next spotlight promotion"/);
  assert.match(home, /setSponsoredAdIndex\(current => \(current \+ 1\) % sponsoredCount\), 6000\)/);
  assert.match(home, /aria-label="Next sponsored promotion"/);
  assert.match(home, /kj-marquee-sponsored/);
  assert.match(home, /<video src=\{currentVideoAd\.creativeUrl\}/);
  assert.match(home, /\["lucky-day-sales", "Lucky Day Sales"\]/);
  assert.match(home, /\["bronya-akyedee", "Bronya Akyedeɛ"\]/);
  assert.match(home, /featured-product-badge/);
  assert.match(premiumSection, /aria-live="polite" aria-atomic="true"/, "premium carousel exposes a concise polite live status for page changes");
  assert.match(home, /campaign-premium-tile/);
  assert.match(css, /\.campaign-premium-reference-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:(?:10|12|14)px/, "premium ads should use two desktop columns with consistent spacing");
  assert.doesNotMatch(home, /Showing \\{premiumAds.length/, "premium ad count status should not be shown");
  assert.match(css, /\.campaign-sponsored-carousel\{display:flex;flex-direction:column/);
  assert.match(css, /\.campaign-premium-tile\{[^}]*aspect-ratio:16\/9/);
  assert.match(css, /\.campaign-premium-reference-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:14px/, "premium campaign cards should use a responsive two-column tablet/desktop grid");
  assert.match(css, /@media\(max-width:760px\)\{[\s\S]*?\.campaign-premium-reference-grid\{grid-template-columns:minmax\(0,1fr\)/, "premium campaign cards should stack on narrow mobile screens");
});



test("homepage promotion carousels share one canonical replaceable-slot count", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /const HOMEPAGE_PROMOTION_SLOT_COUNT = 20/);
  assert.match(home, /const spotlightCount = HOMEPAGE_PROMOTION_SLOT_COUNT/);
  assert.match(home, /const promoSlotCount = HOMEPAGE_PROMOTION_SLOT_COUNT/);
  assert.match(home, /const sponsoredCount = HOMEPAGE_PROMOTION_SLOT_COUNT/);
  assert.doesNotMatch(home, /const (?:spotlightCount|promoSlotCount|sponsoredCount) = 20/);
});

test("savings banner uses the branded placeholder instead of hardcoded product photos", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = home.indexOf('className="campaign-savings-decor campaign-savings-placeholder"');
  const end = home.indexOf("/>", start);
  assert.ok(start >= 0 && end > start, "savings product photo row should be present");
  const decor = home.slice(start, end);
  assert.match(decor, /campaign-savings-placeholder/);
  assert.doesNotMatch(decor, /product-image-placeholder\.svg|images\.unsplash\.com|👟|👜|🎧|📱/, "empty replaceable artwork slot must not contain sample art");
  assert.ok(css.includes(".campaign-savings-banner:not(.campaign-spotlight-carousel) .campaign-savings-placeholder{") && css.includes("border:1px dashed rgba(255,255,255,.9)"), "the savings banner should expose an empty replaceable artwork slot");
});


test("header replaces Premium Ads and currency label with language selector and Ghana flag", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(home, /className="storefront-language-wrap"/);
  assert.match(home, /setLanguage\("en"\)/);
  assert.match(home, /setLanguage\("tw"\)/);
  assert.match(home, /setLanguage\("fr"\)/);
  assert.doesNotMatch(home, /className="premium-ads-nav-cta"/);
  assert.doesNotMatch(home, /Ghana \(GH₵\)|Ghanaian cedi \(GH₵\)|storefront-currency-menu/);
  assert.match(home, /className="storefront-country-flag" role="img" aria-label="Ghana flag"/);
  assert.match(home, /storefront-country-flag-star/);
  assert.doesNotMatch(home, /storefront-country-flag[^>]*>🇬🇭/);
  assert.ok(css.includes("linear-gradient(to bottom,#ce1126 0 33.333%,#fcd116 33.333% 66.666%,#006b3f 66.666% 100%)"));
  assert.match(css, /storefront-country-flag-star/);
  assert.match(css, /\.storefront-language-menu/);
  assert.match(css, /\.storefront-country-flag/);
});


test("open workspace menu stacks above the primary category navigation", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.ok(home.includes("workspace-menu-is-open"), "the header should expose an open-menu state");
  assert.ok(css.includes("html body .header .header-main.workspace-menu-is-open{"), "the header stacking context should rise while open");
  assert.ok(css.includes("html body .header .header-main.workspace-menu-is-open > .workspace-menu-row > .workspace-menu-panel{"), "the dropdown should be layered above navigation");
  assert.ok(css.includes("z-index:10003!important;"), "the menu panel should receive a high stacking level");
  assert.ok(css.includes("html body .header .storefront-primary-nav{") && css.includes("z-index:20!important;"), "category navigation should remain below the open workspace menu");
});


test("storefront has expanded English, Asante Twi and French detail translations", async () => {
  const source = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.ok(source.includes('type Language = "en" | "tw" | "fr"'));
  assert.ok(source.includes("Object.assign(translations.en,"));
  assert.ok(source.includes("Object.assign(translations.tw,"));
  assert.ok(source.includes("Object.assign(translations.fr,"));
  for (const key of ["minimumPrice", "premiumSubtitle", "productDescriptionMissing", "ratingsReviews", "returnsRefunds", "clearFilters"]) {
    assert.ok(source.includes(JSON.stringify(key)), "missing translation key: " + key);
  }
});

test("language selection updates the page language and reacts to saved account changes", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const languageSettings = await readFile(new URL("../src/app/settings/language/page.tsx", import.meta.url), "utf8");
  assert.ok(home.includes('document.documentElement.lang = language === "tw" ? "tw-GH" : language'));
  assert.ok(home.includes('window.addEventListener("kejetia:language-change"'));
  assert.ok(languageSettings.includes('new CustomEvent("kejetia:language-change"'));
});

test("all storefront translation details remain available in the existing three languages", async () => {
  const source = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  for (const key of ["mainNavigation", "chooseLanguage", "allCategories", "productDescriptionMissing", "listingRatingsOnly", "noPublishedReviews", "knowWhatYouBuy", "worthLook"]) {
    assert.ok(source.includes(JSON.stringify(key)), "expected translated detail key: " + key);
  }
  assert.ok(!source.includes("const expandedTranslationKeys = ["));
});


test("new seller listings remain private until explicit moderation approval", async () => {
  const createRoute = await readFile(new URL("../src/app/api/seller/products/route.ts", import.meta.url), "utf8");
  const adminRoute = await readFile(new URL("../src/app/api/admin/products/route.ts", import.meta.url), "utf8");
  const publicProducts = await readFile(new URL("../src/app/api/products/route.ts", import.meta.url), "utf8");
  assert.match(createRoute, /status: "pending_review"/);
  assert.match(adminRoute, /pending_review: \["active", "suspended", "removed"\]/);
  assert.match(adminRoute, /reviewReturnStatus: 1/);
  assert.match(adminRoute, /current\.reviewReturnStatus === "paused" \? "paused" : "active"/);
  assert.match(adminRoute, /\$unset: \{ reviewReturnStatus: "" \}/);
  assert.match(adminRoute, /product_listing_approved/);
  assert.match(adminRoute, /product_listing_rejected/);
  assert.match(publicProducts, /status: "active"/);
  const sellerEditRoute = await readFile(new URL("../src/app/api/seller/products/[id]/route.ts", import.meta.url), "utf8");
  assert.match(sellerEditRoute, /Listings that are inactive, awaiting review, or blocked by moderation can only be restored by an authorised administrator or the applicable subscription renewal/);
  assert.match(sellerEditRoute, /const sellerManageableStatuses = \["active", "paused"\]/);
  assert.match(sellerEditRoute, /!sellerManageableStatuses\.includes\(String\(existing\.status\)\)/);
  assert.match(sellerEditRoute, /updates\.status = "pending_review"/);
});

test("public campaign feed does not impose a hard-coded campaign count cap", async () => {
  const route = await readFile(new URL("../src/app/api/advertising/active/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(route, /\.limit\(40\)/);
});


test("image promotion carousels reserve twenty replaceable slots and use branded white-bag artwork", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const placeholder = await readFile(new URL("../public/assets/product-image-placeholder.svg", import.meta.url), "utf8");
  assert.match(home, /const HOMEPAGE_PROMOTION_SLOT_COUNT = 20/);
  assert.match(home, /const HOMEPAGE_PROMOTION_SLOT_COUNT = 20/);
  assert.match(home, /const HOMEPAGE_PROMOTION_SLOT_COUNT = 20/);
  assert.match(home, /const HOMEPAGE_PROMOTION_SLOT_COUNT = 20/);
  assert.doesNotMatch(home, /Showing \{premiumAds\.length/, "premium carousel should not display ad-count status");
  assert.match(home, /Promotion \{safeSponsoredAdIndex \+ 1\} of \{promoSlotCount\}/);
  assert.match(placeholder, /branded white shopping bag/i);
  assert.match(placeholder, /KEJETIA/);
  assert.match(placeholder, /MARKET/);
  assert.match(placeholder, /fill="#ffffff"/i);
  assert.match(home, /prefers-reduced-motion/);
  assert.match(home, /<video src=\{currentVideoAd\.creativeUrl\}/);
});


test("approved homepage paid-promotion layout keeps content ordered and seller CTA in the header ticker", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const premium = home.indexOf('className="campaign-premium-deals"');
  const dealTiles = home.indexOf('className="campaign-deal-tiles');
  const campaignBanner = home.indexOf('campaign-savings-banner');
  const products = home.indexOf('id="products"');
  const paidZone = home.indexOf('className="homepage-paid-promotions');
  const category = home.indexOf('className="category-rail"');
  const sellerRegisterCta = home.indexOf('href="/seller/register" className="market-announcement-service-action"');
  const headerEnd = home.indexOf("</MarketplaceHeader>");
  assert.ok(premium >= 0 && dealTiles > premium && campaignBanner > dealTiles && products > campaignBanner, "premium cards, deal tiles, sponsored campaign banner, and featured products should appear in order");
  const hero = home.indexOf('className="fresh-home-hero"');
  assert.ok(paidZone > products, "additional paid placements should follow featured products");
  assert.ok(hero >= 0 && category > hero && category < products, "the category row sits directly under the main carousel, before the products");
  assert.ok(sellerRegisterCta >= 0 && sellerRegisterCta < headerEnd && home.includes('trackClassName="market-announcement-service-track"'), "seller CTA should remain available in the compact header service ticker");
  assert.equal((home.match(/className="category-rail"/g) || []).length, 1, "category rail must not be duplicated");
  const categoryStart = home.indexOf('className="category-rail"');
  const categoryEnd = home.indexOf("</section>", categoryStart);
  assert.ok(categoryEnd > categoryStart, "category rail section must have a closing boundary");
  const categoryMarkup = home.slice(categoryStart, categoryEnd);
  assert.doesNotMatch(categoryMarkup, /category-rail-title|All products/, "the category row should not repeat the heading or All Products chip");
  const dealSectionStart = home.indexOf('<section id="deals" className="campaign-deal-tiles container"');
  const dealSectionEnd = home.indexOf("</section>", dealSectionStart);
  const dealMarkup = home.slice(dealSectionStart, dealSectionEnd);
  assert.doesNotMatch(dealMarkup, /campaign-deal-(?:flash|top|best|verified)/, "Flash Sale, Top Deals, Best Sellers, and Verified Stores must not be duplicated in the storefront promotion tiles");
  const promoLinksStart = home.indexOf('<nav className="kejetia-category-promo-links"');
  const promoLinksEnd = home.indexOf("</nav>", promoLinksStart);
  assert.ok(promoLinksStart >= 0 && promoLinksEnd > promoLinksStart, "the grey category bar must contain its dedicated shopping-shortcuts navigation");
  const promoLinksMarkup = home.slice(promoLinksStart, promoLinksEnd);
  assert.doesNotMatch(promoLinksMarkup, /kejetia-category-promo-title/, "Christmas wishes must sit below the category carousel, not inside the grey bar");
  for (const label of ["Flash Sale", "Top Deals", "Best Sellers", "Verified Stores"]) {
    assert.ok(promoLinksMarkup.includes(label), `missing category-bar shortcut: ${label}`);
  }
  assert.equal((promoLinksMarkup.match(/className="kejetia-category-promo-link"/g) || []).length, 5, "the grey bar must expose four shopping shortcuts plus Search Jobs");
  assert.match(promoLinksMarkup, /href="\/jobs"[\s\S]*?Search Jobs/, "Search Jobs must be directly reachable from the grey category bar");
  assert.match(home, /activeFeaturedSeasonalKey === "black-friday"/, "seasonal Black Friday promotions should remain available");
  assert.match(home, /activeFeaturedSeasonalKey === "christmas"/, "seasonal Christmas promotions should remain available");
  assert.match(home, /AKWAABA · \{t\("premiumPromotion"\)\}/, "premium promotion eyebrow should retain the Akwaaba branding while using the localized label");
  for (const [language, label] of [["en", "PREMIUM PROMOTION"], ["tw", "DAWURUBƆ TITIRIW"], ["fr", "PROMOTION PREMIUM"]]) assert.ok(home.includes(`"premiumPromotion":"${label}"`), `premium promotion label should be translated for ${language}`);
  assert.match(home, /campaign-brand-spotlight/);
  assert.match(home, /SEASONAL CAMPAIGN · SPONSORED/);
  assert.match(home, /campaign-advertise-brand-cta/);
  assert.match(css, /\.campaign-deal-tiles\.container\{display:grid;grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  assert.match(css, /@media\(max-width:760px\)[\s\S]*?\.campaign-premium-reference-grid \.campaign-premium-tile:nth-child\(n\+2\)\{display:none\}/);
});

test("premium promotion labels and fallback tile copy use localized translation keys", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

  for (const key of [
    "premiumBrandDeal",
    "discoverMore",
    "premiumPromotion",
    "shopSmartSaveMore",
    "welcomeDeals",
    "favouriteMarketplace",
    "greatProductsSpecialPrices",
    "shopNow",
  ]) {
    assert.match(home, new RegExp('"'+key+'"'), `missing localized promotion key: ${key}`);
  }

  assert.match(home, /\{t\("premiumBrandDeal"\)\}/);
  assert.match(home, /\{t\("discoverMore"\)\}/);
  assert.match(home, /\{t\("premiumPromotion"\)\}/);
  assert.match(home, /\{t\("shopNow"\)\}/);
  assert.doesNotMatch(home, /<small><Crown size=\{13\} fill="currentColor" \/> PREMIUM BRAND DEAL/);
  assert.doesNotMatch(home, /className="campaign-premium-discover">Discover more/);

  for (const lang of ["en", "tw", "fr"]) {
    const line = home.split("\n").find((sourceLine) => sourceLine.startsWith(`Object.assign(translations.${lang},`));
    assert.ok(line, `missing translation dictionary for ${lang}`);
    for (const key of [
      "premiumBrandDeal",
      "discoverMore",
      "premiumPromotion",
      "shopSmartSaveMore",
      "welcomeDeals",
      "favouriteMarketplace",
      "greatProductsSpecialPrices",
      "shopNow",
    ]) {
      assert.ok(line.includes('"'+key+'"'), `missing ${lang} translation: ${key}`);
    }
  }
});


test("paid promotions video and sponsored content use a single full-width column", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.homepage-paid-promotions \.campaign-content-grid\{grid-template-columns:minmax\(0,1fr\)\}/, "paid promotions must override the earlier two-column desktop rule with a full-width layout");
  assert.match(css, /@media\(max-width:760px\)[\s\S]*?\.homepage-paid-promotions \.campaign-content-grid\{grid-template-columns:minmax\(0,1fr\);gap:14px\}/, "the paid promotions layout should remain single-column on mobile");
});
