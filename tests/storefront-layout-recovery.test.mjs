import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";

test("rebuilt storefront uses a scoped responsive layout system", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Clean storefront rebuild v1");
  assert.notEqual(start, -1, "the scoped storefront rebuild layer should exist");
  const fix = css.slice(start);
  assert.match(fix, /\.storefront-rebuild-v1\s*\{[\s\S]*?width:\s*100%/);
  assert.match(fix, /\.storefront-rebuild-v1 \.header-main\.container\s*\{[\s\S]*?min-height:\s*76px/);
  assert.match(fix, /\.storefront-rebuild-v1 \.storefront-nav-inner\s*\{[\s\S]*?width:\s*100%/);
  assert.match(fix, /\.storefront-rebuild-v1 \.campaign-premium-grid\s*\{[\s\S]*?display:\s*grid/);
  assert.match(fix, /\.storefront-rebuild-v1 \.campaign-deal-tile\s*\{[\s\S]*?flex-direction:\s*column/);
  assert.match(fix, /\.storefront-rebuild-v1 \.campaign-brand-empty[\s\S]*?flex-direction:\s*column/);
  assert.match(fix, /\.storefront-rebuild-v1 \.campaign-seller-cta > span:last-child[\s\S]*?flex-direction:\s*column/);
  assert.match(fix, /@media \(max-width: 760px\)[\s\S]*?\.storefront-rebuild-v1 \.product-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
});

test("rebuilt storefront scopes the new visual system without removing announcement rotation or homepage functionality", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /<main className=\{`storefront-rebuild-v1\$\{searchResultsVisible \? " storefront-search-active" : ""\}\$\{mobileLayout \? " kj-mobile-home" : ""\}`\}>/);
  assert.match(home, /market-announcement-carousel/);
  assert.match(home, /const HEADER_ANNOUNCEMENT_GROUPS: readonly \(readonly HeaderAnnouncement\[\]\)\[\] = \[/);
  assert.match(home, /<MarketplaceAnnouncementMarquee/);
  assert.match(home, /market-announcement-service-track/);
  assert.doesNotMatch(home, /announcementIndex|activeAnnouncementSet/);
  assert.match(home, /campaign-premium-reference-grid/);
  assert.match(home, /campaign-brand-spotlight/);
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /html body \.header \.market-announcement-carousel\{\s*\/\* Header polish pass/);
});


test("scoped storefront rules outrank retained legacy important overrides", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Cascade guard: keep legacy global !important rules");
  assert.notEqual(start, -1, "cascade guard should be present after legacy rules");
  const guard = css.slice(start);
  assert.match(guard, /html body \.storefront-rebuild-v1 \.header \.header-main\.container[\s\S]*?height: auto !important/);
  assert.match(guard, /html body \.storefront-rebuild-v1 \.homepage-campaign-layout \.campaign-deal-tiles\.container[\s\S]*?grid-template-columns: repeat\(6, minmax\(0, 1fr\)\) !important/);
  assert.match(guard, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important/);
});


test("empty sponsored, video, brand and seasonal placements are not rendered without approved content", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /if \(!sponsoredAds\.length && !catalogue\.length && !videoAds\.length && !featuredStores\.length && !seasonalCampaign\) return null/);
  assert.match(home, /\(sponsoredAds\.length > 0 \|\| catalogue\.length > 0\) && <section className="campaign-sponsored-section"/);
  assert.match(home, /videoAds\.length > 0 && <section className="campaign-video-section"/);
  assert.match(home, /featuredStores\.length > 0 && <section id="featured-stores"/);
  assert.match(home, /const campaign = activeAdCampaigns\.find\(c => c\.placement === "festival_takeover" && c\.creativeUrl\)!\s*;/);
  assert.match(home, /const campaign = activeAdCampaigns\.find\(c => c\.placement === "festival_takeover" && c\.creativeUrl\)!;\s*if \(!campaign\) return null;/);
});

test("header utility icons use consistent professional controls with accessible focus states", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  for (const selector of [
    "messages-header-action",
    "notification-trigger",
    "account-avatar-only",
  ]) {
    assert.ok(home.includes(selector), "expected header action: " + selector);
    assert.ok(css.includes("header-actions ." + selector), "missing styling for header action: " + selector);
  }
  assert.match(css, /Consistent header utility controls: messages, alerts, saved items and account/);
  assert.match(css, /:focus-visible[\s\S]*?outline: 3px solid rgba\(243,111,33, \.28\)/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?header-actions \.messages-header-action[\s\S]*?width: 36px !important/);
  assert.match(css, /Header utility cards with compact captions/);
  assert.match(css, /messages-header-action > span\.messages-head-icon \+ span[\s\S]*?font-size: 9px !important;[\s\S]*?font-weight: 400 !important/);
  assert.match(css, /notification-trigger > span[\s\S]*?font-size: 9px !important;[\s\S]*?font-weight: 400 !important/);
  assert.match(css, /account-avatar-only > \.account-profile-label[\s\S]*?color: #59636e !important;[\s\S]*?font-size: 9px !important;[\s\S]*?font-weight: 400 !important/);
});

test("marketplace service messages are integrated into the slim two-lane announcement ticker", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /market-announcement-service-track/);
  assert.match(home, /Sell on Kejetia/);
  assert.match(home, /List products · 1-month free trial/);
  assert.match(home, /Advertise with us/);
  assert.match(home, /Promote products · Reviewed campaigns/);
  assert.match(home, /Kejetia AI/);
  assert.match(home, /Try Kejetia AI/);
  assert.match(home, /Search by photo/);
  assert.match(home, /imageSearchInputRef\.current\?\.click\(\)/);
  assert.match(home, /Find trusted business partners/);
  assert.match(home, /Discover brands, manufacturers, suppliers, wholesalers and retailers on Kejetia Online Mall\./);
  assert.match(home, /href="\/seller\/register"/);
  // Ads are managed from the ordinary account; nothing links to a separate business sign-up.
  assert.match(home, /href="\/advertise" className="market-announcement-service-action"/);
  assert.doesNotMatch(home, /href="\/advertiser\/signup"/);
  assert.doesNotMatch(home, /campaign-seller-ctas container campaign-seller-service-row/);
  assert.match(css, /@keyframes kejetia-announcement-marquee-left/);
  assert.match(css, /animation: kejetia-announcement-marquee-left 96s linear infinite/);
  assert.match(css, /@keyframes kejetia-service-ticker-down/);
  assert.match(css, /animation: kejetia-service-ticker-down 24s linear infinite/);
  assert.match(css, /market-announcement-service-detail[\s\S]*?color: #171b24 !important/);
  assert.match(css, /border-right: 1px solid rgba\(255,255,255,\.38\) !important/);
  assert.match(css, /market-announcement-service-action[\s\S]*?border-left: 1px solid #d5d8dd !important/);
});

test("header has iPhone-inspired rounded top corners and orange Wishlist label", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  // The Wishlist trigger no longer renders in the top header; saved items open from the workspace menu.
  assert.doesNotMatch(home, /className="header-action wishlist-head"/);
  assert.match(home, /className="saved-panel" role="dialog"/);
  assert.match(css, /iPhone-inspired rounded upper silhouette and orange Wishlist action/);
  assert.match(css, /border-top-left-radius: 25px !important/);
  assert.match(css, /border-top-right-radius: 25px !important/);
  assert.match(css, /wishlist-head > \.wishlist-action-label[\s\S]*?color: #F36F21 !important;[\s\S]*?font-size: 8px !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?border-top-left-radius: 21px !important/);
});

test("AI-first search and Filter use consistent responsive rounded controls", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /className="search-bar kejetia-ai-search-bar"/);
  assert.match(home, /search-add-button/);
  assert.match(home, /search-microphone-button/);
  assert.match(home, /search-submit-icon kejetia-ai-submit/);
  assert.match(home, /void askAssistant\(search\)/);
  assert.match(home, /<Sparkles size=\{18\}/);
  assert.match(css, /\.search-bar\.kejetia-ai-search-bar[\s\S]*?border-radius: 28px !important/);
  assert.match(css, /header-filter-wrap > \.header-filter-button[\s\S]*?height: 54px !important/);
  assert.match(css, /@media \(min-width: 761px\) and \(max-width: 1280px\)[\s\S]*?height: 50px !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?height: 48px !important/);
});

test("promotional carousel cards use square corners on desktop and mobile", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /Keep the promotional carousel cards square-cornered; header rounding is separate/);
  assert.match(css, /\.fresh-home-pair > \.fresh-home-card,[\s\S]*?border-radius: 0 !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.fresh-home-pair > \.fresh-home-card[\s\S]*?border-radius: 0 !important/);
});

test("lower announcement service ticker uses black text with restrained orange icons", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /market-announcement-service-item strong[\s\S]*?color: #171b24 !important/);
  assert.match(css, /market-announcement-service-detail[\s\S]*?color: #171b24 !important/);
  assert.match(css, /market-announcement-service-action[\s\S]*?color: #171b24 !important/);
  assert.match(css, /market-announcement-service-item > svg[\s\S]*?color: #F36F21 !important/);
});

test("Kejetia AI search uses the approved flat styling and responsive control heights", async () => {
  const css = await readFile(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
  assert.match(css, /\.search-bar\.kejetia-ai-search-bar[\s\S]*?background: #FFFFFF !important/);
  assert.match(css, /\.search-submit-icon\.kejetia-ai-submit[\s\S]*?background: var\(--storefront-orange\) !important/);
  assert.match(css, /\.search-submit-icon\.kejetia-ai-submit:hover[\s\S]*?filter: none !important/);
  assert.match(css, /grid-template-areas: "menu logo search filter actions"/);
  assert.match(css, /header-filter-wrap > \.header-filter-button[\s\S]*?height: 42px !important/);
  assert.match(css, /search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?height: 42px !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?height: 52px !important/);
});

test("global and premium styles use the exact sampled Kejetia orange for strong orange accents", async () => {
  const globalCss = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const premiumCss = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(globalCss, /--brand-orange:#F36F21/);
  assert.match(globalCss, /--brand-orange-rgb:243,111,33/);
  assert.match(globalCss, /--brand-orange-contrast:#202124/);
  assert.match(premiumCss, /--km-premium-orange: #F36F21/);
  assert.match(premiumCss, /Two-line compact announcement marquee/);
  assert.match(premiumCss, /market-announcement-service-item strong[\s\S]*?color: #171b24 !important/);
  assert.match(premiumCss, /search-tool-button\s*\{[\s\S]*?color: #F36F21 !important/);
});

test("search input has no inset border or shadow while parent keeps focus feedback", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /Remove the nested input focus border so the search field reads as one clean pill/);
  assert.match(css, /header-main > \.search-bar > input:not\(\[type="file"\]\),[\s\S]*?border: 0 !important;[\s\S]*?outline: 0 !important;[\s\S]*?box-shadow: none !important/);
  assert.match(css, /header-main > \.search-bar:focus-within[\s\S]*?outline: 3px solid rgba\(243,111,33, \.10\) !important/);
});

test("header filter and language menus render above the carousel and close on outside tap or Escape", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /if \(!target\.closest\("\.storefront-language-wrap"\)\) \{\s*setLanguageMenuOpen\(false\);\s*pinnedDropdownsRef\.current\.delete\("languageMenu"\);\s*\}/);
  assert.match(home, /function closeDropdownsOnEscape\(event: KeyboardEvent\)/);
  assert.match(home, /document\.addEventListener\("keydown", closeDropdownsOnEscape\)/);
  assert.match(home, /document\.removeEventListener\("keydown", closeDropdownsOnEscape\)/);
  assert.match(css, /Keep header dropdowns above the carousel and prevent the rounded header shell\s+from clipping menus/);
  assert.match(css, /main\.storefront-rebuild-v1 > \.header,[\s\S]*?z-index: 10020 !important;[\s\S]*?overflow: visible !important/);
  assert.match(css, /header \.header-filter-panel\s*\{\s*position: absolute !important;\s*z-index: 10080 !important/);
  assert.match(css, /header \.storefront-language-menu\s*\{\s*position: absolute !important;\s*z-index: 10080 !important/);
});

test("Kejetia AI launch and photo search remain available in the downward service ticker", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const start = home.indexOf('trackClassName="market-announcement-service-track"');
  const end = home.indexOf('<div className={mobileMenu ? "container header-main', start);
  const ticker = home.slice(start, end);
  assert.ok(start >= 0 && end > start, "service ticker must exist inside the header");
  assert.match(ticker, /Try Kejetia AI/);
  assert.match(ticker, /Search by photo/);
  assert.match(ticker, /setAssistantAutoSpeak\(true\)/);
  assert.match(ticker, /imageSearchInputRef\.current\?\.click\(\)/);
  assert.match(css, /kejetia-service-ticker-down/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("homepage keeps Featured Products close below the hero carousel", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /Tighten the transition from the hero carousel to Featured Products/);
  assert.match(css, /main\.storefront-rebuild-v1 \.fresh-home-hero\s*\{\s*padding-bottom: 8px !important/);
  assert.match(css, /main\.storefront-rebuild-v1 \.fresh-home-pagination\s*\{\s*padding-top: 12px !important/);
  assert.match(css, /main\.storefront-rebuild-v1 #products\.product-section\.section\.container\s*\{\s*margin-top: 8px !important;\s*padding-top: 0 !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?main\.storefront-rebuild-v1 #products\.product-section\.section\.container\s*\{\s*margin-top: 6px !important;\s*padding-top: 0 !important/);
});

test("hovering a pinned dropdown closes competing unpinned menus before preserving the pinned menu", async () => {
  const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const handlerStart = home.indexOf("function openDropdownOnHover(event: PointerEvent)");
  const handlerEnd = home.indexOf("function closeDropdownsAfterPointerLeaves", handlerStart);
  const handler = home.slice(handlerStart, handlerEnd);
  const activeGuard = handler.indexOf("if (!active) return;");
  const timerClear = handler.indexOf("clearHoverCloseTimer();");
  const competingClose = handler.indexOf("menu.key !== active.key && !pinnedDropdownsRef.current.has(menu.key)");
  const pinnedReturn = handler.indexOf("if (pinnedDropdownsRef.current.has(active.key)) return;");
  assert.ok(activeGuard >= 0 && timerClear > activeGuard, "ignore ordinary page pointerovers before clearing the close timer");
  assert.ok(competingClose > activeGuard && competingClose < pinnedReturn, "close competing unpinned menus before returning for a pinned menu");
});

test("header categories control opens a photo-led mega-menu with category sidebar and dimmed backdrop", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /className="kejetia-category-mega-trigger"/);
  assert.match(home, /aria-controls="kejetia-category-mega-menu"/);
  assert.match(home, /className="kejetia-category-backdrop"/);
  assert.match(home, /className="kejetia-category-mega-menu"[^>]*role="dialog"/);
  assert.match(home, /MEGA_MENU_SUBCATEGORY_LABELS/);
  assert.match(home, /MEGA_MENU_IMAGE_HINTS/);
  assert.match(home, /className="kejetia-category-sidebar"/);
  assert.match(home, /className="kejetia-category-tile-grid"/);
  assert.match(home, /className="kejetia-category-tile"/);
  assert.match(home, /<MarketplaceImage src={tile.image}/);
  assert.match(home, /if \(!target\.closest\("\.kejetia-category-mega-wrap, \.kejetia-category-mega-menu, \.kejetia-category-backdrop"\)\) \{\s*setMegaMenuOpen\(false\);\s*pinnedDropdownsRef\.current\.delete\("megaCategories"\);\s*\}/);
  assert.match(home, /key: "megaCategories", selector: "\.kejetia-category-mega-wrap, \.kejetia-category-mega-menu", setOpen: setMegaMenuOpen/);
  assert.match(home, /if \(!target\.closest\("\.kejetia-category-mega-wrap, \.kejetia-category-mega-menu, \.kejetia-category-backdrop"\)\) \{\s*setMegaMenuOpen\(false\);\s*pinnedDropdownsRef\.current\.delete\("megaCategories"\);/);
  const outsideStart = home.indexOf("function closeDropdownsOutside(event: PointerEvent)");
  const outsideEnd = home.indexOf("function openDropdownOnHover", outsideStart);
  const outsideHandler = home.slice(outsideStart, outsideEnd);
  assert.ok(outsideStart >= 0 && outsideEnd > outsideStart);
  assert.match(outsideHandler, /setSavedOpen\(false\);\s*pinnedDropdownsRef\.current\.delete\("wishlistMenu"\)/);
  assert.match(outsideHandler, /setMegaMenuOpen\(false\);\s*pinnedDropdownsRef\.current\.delete\("megaCategories"\)/);
  assert.doesNotMatch(outsideHandler, /pinnedDropdownsRef\.current\.clear\(\)/);
  assert.match(home, /setMegaMenuOpen\(false\);[\s\S]*?setMobileMenu\(false\)/);
  assert.match(css, /Kejetia visual category mega-menu — photo-led category browsing with a dimmed backdrop/);
  assert.match(css, /\.kejetia-category-backdrop\s*\{[\s\S]*?background: rgba\(17, 24, 39, \.58\) !important/);
  assert.match(css, /\.kejetia-category-mega-menu\s*\{[\s\S]*?grid-template-columns: 276px minmax\(0, 1fr\) !important/);
  assert.match(css, /\.kejetia-category-tile-grid\s*\{[\s\S]*?grid-template-columns: repeat\(5, minmax\(0, 1fr\)\) !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.kejetia-category-tile-grid\s*\{[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important/);

  assert.match(home, /const shouldClose = megaMenuOpen && pinnedDropdownsRef\.current\.has\("megaCategories"\);[\s\S]*?const nextOpen = !shouldClose;[\s\S]*?pinnedDropdownsRef\.current\.add\("megaCategories"\);[\s\S]*?setMegaMenuOpen\(nextOpen\);/);
  assert.match(home, /key: "megaCategories", selector: "\.kejetia-category-mega-wrap, \.kejetia-category-mega-menu"/);
  assert.match(home, /pinnedDropdownsRef\.current\.add\(key\);\s*setOpen\(true\);/);
  assert.match(home, /const shouldClose = megaMenuOpen && pinnedDropdownsRef\.current\.has\("megaCategories"\);[\s\S]*?const nextOpen = !shouldClose;[\s\S]*?pinnedDropdownsRef\.current\.add\("megaCategories"\);[\s\S]*?setMegaMenuOpen\(nextOpen\);/);
  assert.match(home, /function toggleDropdownByUser\(key: string, isOpen: boolean, setOpen: \(open: boolean\) => void\)/);
  assert.match(home, /function closeDropdownByUser\(key: string, setOpen: \(open: boolean\) => void\)/);
  assert.match(css, /html body main\.storefront-rebuild-v1 \.kejetia-category-mega-trigger\s*\{[\s\S]*?z-index: 10042 !important/);
  assert.match(css, /html body main\.storefront-rebuild-v1 \.kejetia-category-backdrop\s*\{[\s\S]*?inset: var\(--kejetia-category-backdrop-top, 114px\) 0 0 !important/);
  assert.match(css, /Final fix: keep the Categories panel visible above the benefits strip and all page content/);
  assert.match(css, /\.trust-strip\.kejetia-benefits-strip,[\s\S]*?overflow: visible !important/);
  assert.match(css, /\.kejetia-category-mega-wrap\s*\{[\s\S]*?z-index: 10041 !important;[\s\S]*?overflow: visible !important/);
  assert.match(css, /\.kejetia-category-mega-menu\s*\{[\s\S]*?z-index: 10040 !important;[\s\S]*?pointer-events: auto !important/);
  assert.match(css, /Square off every announcement surface[\s\S]*?border-top-left-radius: 0 !important;[\s\S]*?border-top-right-radius: 0 !important/);
});

test("header contains continuous announcements, black service ticker, support, and grey Why Kejetia band", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /const HEADER_ANNOUNCEMENT_GROUPS: readonly \(readonly HeaderAnnouncement\[\]\)\[\] = \[/);
  assert.match(home, /<MarketplaceAnnouncementMarquee/);
  assert.match(home, /market-announcement-service-track/);
  assert.match(home, /Discover Ghanaian businesses/);
  assert.match(home, /Contact sellers directly/);
  assert.match(home, /Fresh finds and featured deals/);
  assert.match(home, /className="header-support-menu-wrap"/);
  assert.match(home, /className="header-action header-support-action"/);
  assert.match(home, /aria-haspopup="menu"/);
  const supportMenu = await readFile(new URL("../src/components/MarketplaceSupportMenu.tsx", import.meta.url), "utf8");
  assert.match(home, /<MarketplaceSupportMenu\b/);
  assert.match(supportMenu, /aria-label="Kejetia customer support"/);
  assert.match(supportMenu, /Support centre/);
  assert.match(supportMenu, /Safety centre/);
  assert.match(supportMenu, /Kejetia AI Chat Bot/);
  assert.ok(supportMenu.includes('href: "/support/ai"'));
  assert.doesNotMatch(home, /In-app messages/);
  assert.match(supportMenu, /Chat on WhatsApp/);
  assert.match(supportMenu, /wa\.me\/233540992581/);
  assert.match(supportMenu, /Email support/);
  assert.match(supportMenu, /mailto:support@kejetiaonlinemall\.com/);
  assert.doesNotMatch(supportMenu, /label: "Message support"/);
  assert.doesNotMatch(supportMenu, /label: "Privacy policy"|label: "Terms of use"|label: "Message support"/);
  assert.equal((supportMenu.match(/label: "(?:Support centre|Kejetia AI Chat Bot|Chat on WhatsApp|Email support|Safety centre|Purchase guidance)"/g) || []).length, 6);
  assert.equal((supportMenu.match(/label: "Kejetia AI Chat Bot"/g) || []).length, 1);
  assert.match(supportMenu, /label: "Kejetia AI Chat Bot"/);
  assert.match(supportMenu, /kejetia-ai-sparkle-gradient/);
  assert.ok(supportMenu.includes('label: "Purchase guidance", detail: "Learn about buying, returns, and dispute resolution", href: "/legal/support-policy"'));
  assert.match(home, /Support and help centre/);
  assert.match(home, /className="trust-strip kejetia-benefits-strip"/);
  assert.doesNotMatch(home, /aria-label="Browse product categories"/);
  assert.match(home, /className="category-rail" aria-label="Shop by category"/);
  assert.doesNotMatch(home, /Why choose Kejetia Online Mall\?/);
  assert.doesNotMatch(home, /activeAnnouncementSet|announcementIndex/);
  const headerEnd = home.indexOf("</MarketplaceHeader>");
  const trustStart = home.indexOf('className="trust-strip kejetia-benefits-strip"');
  const trustEnd = home.indexOf("</section>", trustStart);
  const trustMarkup = home.slice(trustStart, trustEnd);
  assert.doesNotMatch(trustMarkup, /Clear product details|Discover Ghanaian businesses|Contact sellers directly/);
  assert.doesNotMatch(home, /\{false\s*&&\s*\(\s*<section className="trust-strip kejetia-benefits-strip"/, "the grey category benefits strip must remain rendered");
  const heroStart = home.indexOf('className="fresh-home-hero"');
  assert.ok(headerEnd > trustStart && trustStart > 0 && trustEnd > trustStart && heroStart > headerEnd, "trust band must appear inside the sticky header before the hero");
  assert.equal((home.match(/className="trust-strip kejetia-benefits-strip"/g) || []).length, 1);
  assert.match(css, /animation: kejetia-announcement-marquee-left 96s linear infinite/);
  assert.match(css, /animation: kejetia-service-ticker-down 24s linear infinite/);
  assert.match(css, /market-announcement-service-item strong[\s\S]*?color: #171b24 !important/);
  assert.match(css, /header-actions \.header-support-action\s*\{[\s\S]*?background: #fff6f0 !important/);
  assert.match(css, /Approved compact header and grey category benefits bar|neutral grey|background: #62666b !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?trust-strip\.kejetia-benefits-strip/);
});


test("account avatar only shows a dropdown chevron when signed in and greets authenticated users by first name", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /account-avatar-only \$\{isAuthenticated \? "account-avatar-authenticated" : "account-avatar-signed-out"\}/);
  assert.match(home, /account-profile-label.*isAuthenticated.*Sign In/);
  assert.match(home, /account-dropdown-indicator/);
  assert.match(css, /account-avatar-only\.account-avatar-signed-out > \.account-dropdown-indicator[\s\S]*?display: none !important/);
  assert.match(css, /account-avatar-only\.account-avatar-authenticated > \.account-dropdown-indicator[\s\S]*?display: inline-flex !important/);
  assert.match(css, /account-avatar-authenticated \{[\s\S]*?min-width: 96px !important/);
});

test("header message, support, notifications, wishlist and account actions use transparent icon-label layouts", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.ok(home.includes('className="header-action messages-header-action"'));
  assert.ok(home.includes('className="header-action notification-trigger"'));
  assert.doesNotMatch(home, /className="wishlist-action-label">Wishlist/);
  assert.ok(home.includes('account-avatar-only ${isAuthenticated ? "account-avatar-authenticated" : "account-avatar-signed-out"}'));
  assert.match(home, /className="header-action header-support-action"/);
  const start = css.lastIndexOf("Final header action refinement: remove capsule buttons and give every icon a readable label.");
  assert.notEqual(start, -1, "final transparent header-action layout should exist");
  const refinement = css.slice(start);
  assert.match(refinement, /\.header-action,[\s\S]*?background: transparent !important;[\s\S]*?border-radius: 0 !important;[\s\S]*?box-shadow: none !important/);
  assert.match(refinement, /\.wishlist-action-label[\s\S]*?display: block !important;[\s\S]*?white-space: nowrap !important/);
  assert.match(refinement, /\.header-support-action > span[\s\S]*?display: block !important/);
  assert.match(refinement, /@media \(max-width: 760px\)[\s\S]*?header-support-action[\s\S]*?display: inline-flex !important/);
});

test("header utility labels remain visible and concise across desktop and mobile", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.ok(home.includes("<span>Messages</span>"));
  assert.ok(home.includes("<span>Support</span>"));
  assert.ok(home.includes('<span>{t("notifications")}</span>'));
  assert.ok(!home.includes('className="wishlist-action-label">Wishlist'));
  assert.match(home, /account-profile-label.*Hi,.*Sign In/);
  assert.ok(css.includes("Header utility labels: consistently stack each orange icon above a readable text label"));
  assert.ok(css.includes("flex-direction: column !important"));
  assert.ok(css.includes("@media (max-width: 760px)"));
  assert.ok(css.includes("account-avatar-only.account-avatar-signed-out > .account-dropdown-indicator"));
  assert.ok(css.includes("account-avatar-only.account-avatar-authenticated > .account-dropdown-indicator"));
});

test("workspace keeps saved items and preserves guest sign-in return flow without duplicating the header menu", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const workspace = await readFile(new URL("../src/app/workspace/page.tsx", import.meta.url), "utf8");
  const sharedMenu = await readFile(new URL("../src/components/WorkspaceMenuContent.tsx", import.meta.url), "utf8");
  assert.match(workspace, /href: "\/\?saved=1"/);
  assert.match(home, /<WorkspaceMenuContent onNavigate=/);
  assert.match(sharedMenu, /label: "Saved items", href: "\/\?saved=1"/);
  assert.match(sharedMenu, /label: "Track my orders", href: "\/orders"/);
  assert.match(home, /if \(wantsSaved && isAuthenticated\) setSavedOpen\(true\)/);
  assert.match(home, /router\.push\("\/account\?returnTo=%2F%3Fsaved%3D1&authReason=saved"\)/);
  assert.match(home, /if \(url\.searchParams\.get\("saved"\) === "1"\)/);
  assert.doesNotMatch(home, /href="\/\?saved=1"\s+aria-label="Wishlist"/);
});

test("account chevron is hidden when signed out and visible when authenticated at every viewport", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /account-avatar-only\.account-avatar-signed-out > \.account-dropdown-indicator\s*\{[\s\S]*?display: none !important;[\s\S]*?visibility: hidden !important/);
  assert.match(css, /account-avatar-only\.account-avatar-authenticated > \.account-dropdown-indicator\s*\{[\s\S]*?display: inline-flex !important;[\s\S]*?visibility: visible !important/);
});

test("mobile bottom navigation keeps all shortcut items evenly spaced inside the storefront", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /main\.storefront-rebuild-v1 \.mobile-bottom-nav > a,[\s\S]*?main\.storefront-rebuild-v1 \.mobile-bottom-nav > \.mobile-bottom-notification-trigger \{[\s\S]*?flex: 1 1 25% !important/);
  assert.match(css, /main\.storefront-rebuild-v1 \.mobile-bottom-nav > \.mobile-bottom-notification-trigger > button \{[\s\S]*?width: 100% !important/);
  assert.match(css, /main\.storefront-rebuild-v1 \.mobile-bottom-nav > \.mobile-bottom-filter-trigger > button \{[\s\S]*?width: 100% !important/);
});

test("tablet header visibility rule preserves the authenticated account greeting and chevron", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.ok(css.includes(".header-action > span:not(.messages-head-icon):not(.saved-head-icon):not(.account-profile-label):not(.account-dropdown-indicator)"));
  assert.match(css, /@media \(max-width: 1100px\)[\s\S]*?header-action\.account-header-action\.account-avatar-only\.account-avatar-signed-out > \.account-profile-label\s*\{[\s\S]*?display: none !important;[\s\S]*?visibility: hidden !important;[\s\S]*?opacity: 0 !important/);
  assert.match(css, /@media \(max-width: 1100px\)[\s\S]*?account-avatar-signed-out > \.account-profile-label\s*\{[\s\S]*?display: none !important;[\s\S]*?visibility: hidden !important;[\s\S]*?opacity: 0 !important/);
  assert.ok(css.includes("@media (max-width: 1100px)"));
  assert.ok(css.includes(".header-actions .header-action.account-header-action.account-avatar-only.account-avatar-authenticated > .account-dropdown-indicator"));
  assert.ok(css.includes(".header-actions .header-action.account-header-action.account-avatar-only.account-avatar-authenticated > .account-profile-label"));
});

test("reduced-motion announcement fallback exposes every unique service action without clipping", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const fallbackStart = css.lastIndexOf("/* Accessible static fallback: reduced-motion users must be able to reach every service action. */");
  assert.notEqual(fallbackStart, -1, "reduced-motion fallback must be defined after ticker sizing rules");
  const fallback = css.slice(fallbackStart);
  assert.match(fallback, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(fallback, /\.market-announcement-service-track\s*\{[\s\S]*?animation: none !important;[\s\S]*?transform: none !important/);
  assert.match(fallback, /\.market-announcement-service-item\s*\{[\s\S]*?height: auto !important;[\s\S]*?overflow: visible !important/);
  assert.match(fallback, /\.market-announcement-service-clone\s*\{\s*display: none !important/);
  assert.match(fallback, /\.market-announcement-carousel\s*\{[\s\S]*?height: auto !important;[\s\S]*?overflow: visible !important/);
  assert.match(home, /market-announcement-service-item/);
  for (const action of ["Sell on Kejetia", "Find trusted business partners", "Kejetia AI", "Advertise with us"]) {
    assert.ok(home.includes(action), "service ticker must retain the unique action: " + action);
  }
});

test("service ticker uses a relative loop offset rather than a mobile-specific hard-coded pixel offset", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const start = css.indexOf("@keyframes kejetia-service-ticker-down");
  const end = css.indexOf("}", css.indexOf("}", start) + 1) + 1;
  const keyframes = css.slice(start, end);
  assert.match(keyframes, /from\s*\{\s*transform:\s*translateY\(-50%\)/);
  assert.match(keyframes, /to\s*\{\s*transform:\s*translateY\(0\)/);
  assert.doesNotMatch(keyframes, /translateY\(-104px\)|translateY\(-100px\)/);
});


test("header utility actions retain visible names, transparent styling, and unread badges on desktop and mobile", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const finalLayer = css.slice(css.lastIndexOf("Final responsive header utility correction"));
  for (const selector of [
    ".messages-header-action", ".notification-trigger", ".wishlist-head",
    ".account-avatar-only", ".header-support-action"
  ]) assert.ok(finalLayer.includes(selector), `missing responsive utility selector: ${selector}`);
  assert.match(finalLayer, /background:\s*transparent !important/);
  assert.match(finalLayer, /messages-head-icon i[\s\S]*?background:\s*#f36f21 !important/);
  assert.match(finalLayer, /wishlist-head > \.wishlist-action-label[\s\S]*?visibility:\s*visible !important/);
  assert.match(finalLayer, /header-support-action > span[\s\S]*?display:\s*inline !important/);
  assert.match(finalLayer, /@media \(max-width: 760px\)[\s\S]*?account-avatar-only > \.account-profile-label[\s\S]*?visibility:\s*visible !important/);
});


test("tablet header utility actions can wrap without horizontal overflow", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const responsiveStart = css.lastIndexOf("/* Mid-width layouts must not let full utility labels push header controls off-screen. */");
  assert.notEqual(responsiveStart, -1);
  const responsive = css.slice(responsiveStart);
  assert.ok(responsive.includes("@media (min-width: 761px) and (max-width: 1280px)"));
  assert.ok(responsive.includes("flex-wrap: wrap !important"));
  assert.ok(responsive.includes(".account-avatar-only > .account-profile-label"));
  assert.ok(responsive.includes("white-space: normal !important;"));
  assert.ok(responsive.includes("overflow-wrap: anywhere !important"));
});

test("tablet header preserves the authenticated account label and chevron while hiding the signed-out label", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.ok(css.includes(".header-action > span:not(.messages-head-icon):not(.saved-head-icon):not(.account-profile-label):not(.account-dropdown-indicator)"));
  assert.match(css, /account-avatar-signed-out > \.account-profile-label\s*\{[\s\S]*?display: none !important/);
  assert.match(css, /account-avatar-authenticated > \.account-profile-label\s*\{[\s\S]*?display: inline-block !important/);
  assert.match(css, /account-avatar-authenticated > \.account-dropdown-indicator\s*\{[\s\S]*?display: inline-flex !important/);
});


test("wishlist URL cleanup only happens after the panel has been opened and dismissed", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.ok(home.includes("const savedWasOpenRef = useRef(false)"));
  assert.ok(home.includes('if (accountAuthLoading || typeof window === "undefined") return;'));
  assert.ok(home.includes("if (savedOpen) {"));
  assert.ok(home.includes("savedWasOpenRef.current = true;"));
  assert.ok(home.includes("if (!savedWasOpenRef.current) return;"));
  assert.ok(home.includes('if (url.searchParams.get("saved") === "1") {'));
  assert.ok(home.includes('url.searchParams.delete("saved")'));
  assert.ok(home.includes('window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)'));
  assert.ok(home.includes("savedWasOpenRef.current = false;"));
  assert.ok(home.includes("}, [accountAuthLoading, savedOpen]);"));
});

test("dismissed wishlist clears saved URL flag while preserving unrelated URL state", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.ok(home.includes('if (url.searchParams.get("saved") === "1") {'));
  assert.ok(home.includes('url.searchParams.delete("saved")'));
  assert.ok(home.includes('window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)'));
  assert.ok(home.includes("savedWasOpenRef.current = false;"));
  assert.ok(home.includes("}, [accountAuthLoading, savedOpen]);"));
});


test("support menu omits Message support while internal options retain Next.js navigation", async () => {
  const home = await readFile(new URL("../src/components/MarketplaceSupportMenu.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(
    home,
    /label:\s*"Message support"/,
    "Message support must not appear as a support dropdown option"
  );
  assert.match(
    home,
    /return \(\s*<Link key=\{item\.label\} role="menuitem" href=\{item\.href\}/,
    "internal support menu destinations should be passed to Next.js Link"
  );
});


test("dropdown pointer leave uses a short grace period unless the menu is pinned", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /function closeDropdownsAfterPointerLeaves\(event: PointerEvent\)[\s\S]*?if \(!active\) return;[\s\S]*?if \(pinnedDropdownsRef\.current\.has\(active\.key\)\) return;[\s\S]*?hoverCloseTimer = setTimeout\(\(\) => \{[\s\S]*?if \(!pinnedDropdownsRef\.current\.has\(active\.key\)\) active\.setOpen\(false\);[\s\S]*?\}, 180\)/);
  assert.match(home, /function openDropdownOnHover\(event: PointerEvent\)[\s\S]*?const active = menuFor\(target\);[\s\S]*?if \(!active\) return;[\s\S]*?clearHoverCloseTimer\(\)/);
});

test("hover dismissal waits briefly and ordinary pointerovers do not cancel the timer", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const start = home.indexOf("function openDropdownOnHover(event: PointerEvent)");
  const end = home.indexOf("function closeDropdownsAfterPointerLeaves", start);
  const handler = home.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(home, /hoverCloseTimer = setTimeout\(\(\) => \{/);
  assert.match(home, /\}, 180\);/);
  assert.match(handler, /if \(!active\) return;[\s\S]*?clearHoverCloseTimer\(\)/);
});

test("hovering a pinned menu closes competing unpinned menus", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const start = home.indexOf("function openDropdownOnHover(event: PointerEvent)");
  const end = home.indexOf("function closeDropdownsAfterPointerLeaves", start);
  const handler = home.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(handler, /menu\.key !== active\.key && !pinnedDropdownsRef\.current\.has\(menu\.key\)/);
  assert.match(handler, /menu\.setOpen\(false\)[\s\S]*?if \(pinnedDropdownsRef\.current\.has\(active\.key\)\) return/);
});

test("in-panel dismissals clear the matching dropdown pin", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.ok(home.includes('saved-panel-footer'));
  assert.match(home, /className="workspace-menu-panel workspace-menu-panel-grouped"[\s\S]*?closeDropdownByUser\("workspace", setMobileMenu\)/);
  assert.match(home, /function closeDropdownByUser\(key: string, setOpen: \(open: boolean\) => void\)[\s\S]*?pinnedDropdownsRef\.current\.delete\(key\);[\s\S]*?setOpen\(false\)/);
  assert.ok(home.includes('onClick={() => { setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu"); }}'));
  assert.ok(home.includes('onSelect={() => closeDropdownByUser("supportMenu", setSupportMenuOpen)}'));
  assert.ok(home.includes('pinnedDropdownsRef.current.delete("wishlistMenu")'));
  assert.ok(home.includes('pinnedDropdownsRef.current.delete("filters")'));
});


test("dropdown dismissal clears stale pins and the category trigger remains above its backdrop", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const supportTriggerStart = home.indexOf('className="header-action header-support-action"');
  const supportTriggerEnd = home.indexOf('</button>', supportTriggerStart);
  const supportTrigger = home.slice(supportTriggerStart, supportTriggerEnd);
  for (const snippet of [
    'setSavedOpen(false); pinnedDropdownsRef.current.delete("wishlistMenu");',
    'setAccountSwitcherOpen(false); pinnedDropdownsRef.current.delete("accountMenu");',
    'setHeaderFiltersOpen(false); pinnedDropdownsRef.current.delete("filters");',
    'setLanguageMenuOpen(false); pinnedDropdownsRef.current.delete("languageMenu");',
    'setMegaMenuOpen(false); pinnedDropdownsRef.current.delete("megaCategories");'
  ]) assert.ok(supportTrigger.includes(snippet), "support trigger must clear sibling pin: " + snippet);
  const backdropRule = css.slice(css.lastIndexOf("/* Dropdown interaction fix: keep the category trigger clickable above the page backdrop. */"));
  assert.ok(backdropRule.includes("z-index: 10039 !important"));
  assert.ok(backdropRule.includes("z-index: 10041 !important"));
  assert.ok(backdropRule.includes("z-index: 10042 !important"));
});

test("mega-menu category selections clear the active pin and close the menu", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const selectionStart = home.indexOf("const applyMegaMenuSelection =");
  const selectionEnd = home.indexOf("\n\n  return (", selectionStart);
  assert.ok(selectionStart >= 0 && selectionEnd > selectionStart, "the current mega-menu selection handler must exist");
  const selectionHandler = home.slice(selectionStart, selectionEnd);
  assert.match(selectionHandler, /setActiveCategory\(category\)/);
  assert.match(selectionHandler, /refreshCatalogueWithFilters\(\{\}, query, category, activeBusinessType\)/);
  assert.match(selectionHandler, /setMegaMenuOpen\(false\)/);
  assert.match(selectionHandler, /pinnedDropdownsRef\.current\.delete\("megaCategories"\)/);
});

test("dropdown pointer leave uses a short grace period and preserves pinned menus", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /function closeDropdownsAfterPointerLeaves\(event: PointerEvent\)[\s\S]*?if \(pinnedDropdownsRef\.current\.has\(active\.key\)\) return;[\s\S]*?hoverCloseTimer = setTimeout\([\s\S]*?\}, 180\)/);
  const start = home.indexOf("function openDropdownOnHover(event: PointerEvent)");
  const end = home.indexOf("function closeDropdownsAfterPointerLeaves", start);
  const handler = home.slice(start, end);
  assert.ok(handler.indexOf("if (!active) return;") < handler.indexOf("clearHoverCloseTimer()"));
});
 
test("menu click-close paths clear their pin and category trigger sits above backdrop", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /onSelect=\{\(\) => closeDropdownByUser\("supportMenu", setSupportMenuOpen\)\}/);
  assert.match(home, /onClick=\{\(\) => closeDropdownByUser\("accountMenu", setAccountSwitcherOpen\)\}/);
  assert.match(css, /html body main\.storefront-rebuild-v1 \.kejetia-category-mega-trigger\s*\{[\s\S]*?z-index: 10042 !important/);
});


test("dropdown hover dismissal preserves the grace period and ignores ordinary page pointerovers", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const hoverStart = home.indexOf("function openDropdownOnHover(event: PointerEvent)");
  const leaveStart = home.indexOf("function closeDropdownsAfterPointerLeaves", hoverStart);
  const leaveEnd = home.indexOf("function closeDropdownsOnEscape", leaveStart);
  const hoverHandler = home.slice(hoverStart, leaveStart);
  const leaveHandler = home.slice(leaveStart, leaveEnd);
  assert.ok(hoverStart >= 0 && leaveStart > hoverStart && leaveEnd > leaveStart);
  assert.match(hoverHandler, /const active = menuFor\(target\);[\s\S]*?if \(!active\) return;[\s\S]*?clearHoverCloseTimer\(\)/);
  assert.match(leaveHandler, /hoverCloseTimer = setTimeout\(\(\) => \{[\s\S]*?\}, 180\);/);
  assert.match(home, /function closeDropdownsOnEscape[\s\S]*?clearTimeout\(hoverCloseTimer\)/);
  assert.match(home, /menu\.key !== active\.key && !pinnedDropdownsRef\.current\.has\(menu\.key\)/);
  assert.match(home, /if \(pinnedDropdownsRef\.current\.has\(active\.key\)\) return/);
});

test("category mega-menu backdrop is excluded from hover bridge and stays below the trigger", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const hoverSelectorsStart = home.indexOf("const hoverMenus = [");
  const hoverSelectorsEnd = home.indexOf("];", hoverSelectorsStart);
  const hoverSelectors = home.slice(hoverSelectorsStart, hoverSelectorsEnd);
  assert.ok(hoverSelectorsStart >= 0 && hoverSelectorsEnd > hoverSelectorsStart);
  assert.ok(hoverSelectors.includes('selector: ".kejetia-category-mega-wrap, .kejetia-category-mega-menu"'));
  assert.ok(!hoverSelectors.includes(".kejetia-category-backdrop"));
  assert.match(home, /if \(!target\.closest\("\.kejetia-category-mega-wrap, \.kejetia-category-mega-menu, \.kejetia-category-backdrop"\)\) \{[\s\S]*?setMegaMenuOpen\(false\);[\s\S]*?pinnedDropdownsRef\.current\.delete\("megaCategories"\);[\s\S]*?\}/);
  assert.match(css, /\.kejetia-category-mega-trigger\s*\{[\s\S]*?z-index: 10042 !important/);
  assert.match(css, /\.kejetia-category-backdrop\s*\{[\s\S]*?inset: var\(--kejetia-category-backdrop-top, 114px\) 0 0 !important/);
});


test("outside clicks clear only the dismissed menu pin and preserve the menu being used", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const start = home.indexOf("function closeDropdownsOutside(event: PointerEvent)");
  const end = home.indexOf("function openDropdownOnHover", start);
  const handler = home.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(handler, /pinnedDropdownsRef\.current\.clear\(\)/);
  for (const key of ["wishlistMenu", "accountMenu", "supportMenu", "filters", "languageMenu", "megaCategories", "workspace"]) {
    assert.ok(handler.includes('pinnedDropdownsRef.current.delete("' + key + '")'), "outside dismissal must clear " + key);
  }
});


test("category strip is deep grey, overlays the hero edge, and keeps its menu above the page", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(home, /className="trust-strip kejetia-benefits-strip"/);
  assert.match(home, /className="kejetia-category-mega-trigger"[\s\S]*?setMegaMenuOpen\(nextOpen\)/);
  const finalLayeringFix = css.slice(css.lastIndexOf("/* Header category strip: strong grey"));
  assert.match(finalLayeringFix, /z-index: 10030 !important/);
  assert.match(finalLayeringFix, /margin-bottom: -28px !important/);
  assert.match(finalLayeringFix, /background-color: #343a40 !important/);
  assert.match(finalLayeringFix, /kejetia-category-mega-wrap[\s\S]*?z-index: 10041 !important/);
  assert.match(finalLayeringFix, /kejetia-category-mega-trigger[\s\S]*?z-index: 10042 !important[\s\S]*?pointer-events: auto !important/);
  assert.match(finalLayeringFix, /kejetia-category-mega-menu[\s\S]*?z-index: 10040 !important[\s\S]*?pointer-events: auto !important/);
});


test("final compact header override wins over pale-grey strip rules and preserves hover-open click pinning", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const finalOverride = css.slice(css.lastIndexOf("/* FINAL live fix: compact-storefront-header.css"));
  assert.match(finalOverride, /background-color: #343a40 !important/);
  assert.match(finalOverride, /margin: 0 0 -28px !important/);
  assert.match(finalOverride, /z-index: 10030 !important/);
  assert.match(finalOverride, /kejetia-category-mega-menu[\s\S]*?z-index: 10040 !important[\s\S]*?pointer-events: auto !important/);
  assert.match(home, /const shouldClose = megaMenuOpen && pinnedDropdownsRef\.current\.has\("megaCategories"\)/);
  assert.match(home, /const nextOpen = !shouldClose/);
});

test("Wishlist and order tracking stay in workspace while Support remains header-only", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  assert.doesNotMatch(home, /className="header-action wishlist-head"/);
  assert.match(home, /className="header-action header-support-action"/);
  const sharedMenu = await readFile(new URL("../src/components/WorkspaceMenuContent.tsx", import.meta.url), "utf8");
  assert.match(sharedMenu, /label: "Saved items", href: "\/\?saved=1"/);
  assert.match(sharedMenu, /label: "Track my orders", href: "\/orders"/);
  assert.match(css, /\.saved-wrap > button\.wishlist-head\s*\{\s*display: none !important;[\s\S]*?visibility: hidden !important/);
  assert.doesNotMatch(css, /header-support-menu-wrap > button\.header-support-action\s*\{\s*display: none !important/);
});



test("header workspace menu is a single entry point and workspace sections do not repeat quick-action or workflow panels", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const menuStart = home.indexOf('id="homepage-workspace-menu"');
  const menuEnd = home.indexOf('<Link className="brand brand-logo-link', menuStart);
  assert.notEqual(menuStart, -1, "workspace menu should exist");
  assert.notEqual(menuEnd, -1, "workspace menu should close before the brand");
  const menu = home.slice(menuStart, menuEnd);
  const sharedMenu = await readFile(new URL("../src/components/WorkspaceMenuContent.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(home, /Open workspace overview/);
  assert.equal(menu.includes('<Link href="/workspace"'), false, "workspace overview link should be absent");
  assert.match(menu, /<WorkspaceMenuContent onNavigate=/);
  assert.match(sharedMenu, /label: "Saved items"/);
  assert.match(sharedMenu, /label: "Track my orders"/);
  assert.doesNotMatch(sharedMenu, /Support centre|Order and payment help|Kejetia AI Chat Bot|title: "Support"/);
  assert.match(home, /className="header-action header-support-action"/);

  const workspace = await readFile(new URL("../src/app/workspace/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(workspace, /className="workspace-quick"/);
  assert.doesNotMatch(workspace, /className="workspace-workflow"/);
  assert.match(workspace, /title: "Orders & tracking"/);
  assert.match(workspace, /title: "Saved items"/);
  assert.match(workspace, /title: "Settings & security"/);
});


test("compact header hides Wishlist from the header but preserves the header-only Support action", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  assert.match(css, /\.saved-wrap > button\.wishlist-head\s*\{\s*display: none !important;[\s\S]*?visibility: hidden !important/);
  assert.doesNotMatch(css, /header-support-menu-wrap > button\.header-support-action\s*\{\s*display: none !important;[\s\S]*?visibility: hidden !important/);
});



test("Kejetia storefront uses one AI-first search bar with plus-photo, microphone and sparkle submit on all breakpoints", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const finalCss = await readFile(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
  const start = home.indexOf('<form className="search-bar kejetia-ai-search-bar"');
  const end = home.indexOf("</form>", start);
  assert.notEqual(start, -1, "unified AI search form should exist");
  assert.notEqual(end, -1, "unified AI search form should close");
  const form = home.slice(start, end);
  assert.match(form, /void askAssistant\(search\)/, "every text prompt should be sent to Kejetia AI");
  assert.match(form, /search-add-button[\s\S]*?imageSearchInputRef\.current\?\.click\(\)/, "plus button should open photo upload");
  assert.match(form, /Start voice search/, "microphone control should remain available");
  assert.match(form, /search-submit-icon kejetia-ai-submit[\s\S]*?<Sparkles/);
  assert.doesNotMatch(form, /<Search\s/, "submit should use the AI sparkle icon, not a conventional search icon");
  assert.match(home, /Ask Kejetia AI about products, brands and more/);
  assert.match(css, /\.search-bar\.kejetia-ai-search-bar/);
  assert.match(css, /@media \(min-width: 761px\) and \(max-width: 1280px\)/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(finalCss, /search-submit-icon\.kejetia-ai-submit[\s\S]*?background: var\(--storefront-orange\) !important/);
});


test("desktop AI search appears before Filter and Filter matches search height", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  assert.match(css, /grid-template-areas: "menu logo search filter actions"/);
  assert.match(css, /header-filter-wrap > \.header-filter-button\s*\{[\s\S]*?height: 54px !important/);
  assert.match(css, /@media \(min-width: 761px\) and \(max-width: 1280px\)[\s\S]*?header-filter-wrap > \.header-filter-button[\s\S]*?height: 50px !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?header-filter-wrap > \.header-filter-button[\s\S]*?height: 48px !important/);
});


test("approved slim header keeps search before Filter, matches their heights, and removes horizontal borders", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const approved = css.slice(css.lastIndexOf("/* Approved slim header: compact vertical height and place Filter after AI search. */"));
  assert.ok(approved.length > 0, "approved slim header override should be present");
  assert.match(approved, /grid-template-areas:\s*"menu logo search filter actions"/);
  assert.match(approved, /search-bar\.kejetia-ai-search-bar[\s\S]*?height: 44px !important/);
  assert.match(approved, /header-filter-wrap > \.header-filter-button[\s\S]*?height: 44px !important/);
  const tablet = approved.slice(approved.indexOf("@media (min-width: 761px) and (max-width: 1280px)"), approved.indexOf("@media (max-width: 760px)"));
  assert.match(tablet, /search-bar\.kejetia-ai-search-bar,[\s\S]*?header-filter-wrap > \.header-filter-button\s*\{\s*height: 42px !important/);
  const mobile = approved.slice(approved.indexOf("@media (max-width: 760px)"), approved.indexOf("html body main.storefront-rebuild-v1 > header.header,"));
  assert.match(mobile, /search-bar\.kejetia-ai-search-bar,[\s\S]*?header-filter-wrap > \.header-filter-button\s*\{\s*height: 40px !important/);
  assert.match(approved, /html body main\.storefront-rebuild-v1 > header\.header,[\s\S]*?border: 0 !important/);
});

test("production header explicitly places search before Filter and keeps controls slim and vertically aligned", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Production correction: explicitly place every desktop header item"));
  assert.ok(fix.length > 0, "production header correction should be present");
  assert.match(fix, /grid-template-areas:\s*"menu logo search filter actions"/);
  assert.match(fix, /\.workspace-menu-row\s*\{[\s\S]*?grid-area: menu !important/);
  assert.match(fix, /\.brand-logo-link\s*\{[\s\S]*?grid-area: logo !important/);
  assert.match(fix, /\.search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?grid-area: search !important[\s\S]*?height: 40px !important/);
  assert.match(fix, /\.header-filter-wrap\s*\{[\s\S]*?grid-area: filter !important[\s\S]*?height: 40px !important/);
  assert.match(fix, /\.header-actions\s*\{[\s\S]*?grid-area: actions !important[\s\S]*?align-items: center !important/);
  assert.match(fix, /height: 56px !important/);
  assert.match(fix, /\.search-bar\.kejetia-ai-search-bar input:not\(\[type="file"\]\)\s*\{[\s\S]*?line-height: 20px !important/);
});

test("production header override matches the rendered storefront ancestry and orders search before Filter", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const marker = "/* Final production override: use the actual storefront/header ancestry.";
  const start = css.lastIndexOf(marker);
  const nextSection = css.indexOf("\n/* ", start + marker.length);
  const fix = css.slice(start, nextSection === -1 ? css.length : nextSection);
  assert.ok(fix.length > 0);
  assert.match(fix, /html body \.storefront-rebuild-v1 \.header \.header-main\.container/);
  assert.match(fix, /grid-template-areas:\s*"menu logo search filter actions"/);
  assert.match(fix, /\.header-main\.container > \.search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?grid-area: search !important[\s\S]*?height: 40px !important/);
  assert.match(fix, /\.header-main\.container > \.header-filter-wrap\s*\{[\s\S]*?grid-area: filter !important[\s\S]*?height: 40px !important/);
  assert.match(fix, /\.header-main\.container > \.header-actions\s*\{[\s\S]*?grid-area: actions !important/);
  assert.match(fix, /height: 56px !important/);
  assert.doesNotMatch(fix, /main\.storefront-rebuild-v1\s*>\s*header\.header\s*>/);
});

test("desktop Filter is explicitly placed immediately after AI search and before language/actions", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Definitive desktop placement: keep Filter after the AI search"));
  assert.match(fix, /grid-template-columns:\s*40px 150px minmax\(220px, 1fr\) 92px max-content !important/);
  assert.match(fix, /\.header-main\.container > \.search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?grid-column: 3 !important/);
  assert.match(fix, /\.header-main\.container > \.header-filter-wrap\s*\{[\s\S]*?grid-column: 4 !important[\s\S]*?height: 40px !important/);
  assert.match(fix, /\.header-main\.container > \.header-actions\s*\{[\s\S]*?grid-column: 5 !important/);
  assert.match(fix, /grid-template-areas: none !important/);
});

test("header language selector displays full language names instead of abbreviations", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Show full language names in the header"));
  assert.match(fix, /\.storefront-language-full\s*\{[\s\S]*?display: inline !important/);
  assert.match(fix, /\.storefront-language-short\s*\{\s*display: none !important/);
  assert.match(fix, /white-space: nowrap !important/);
});

test("Kejetia search and Filter use Temu-inspired 50px control heights", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Temu-inspired search dimensions"));
  assert.match(fix, /\.search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?height: 50px !important[\s\S]*?border-radius: 999px !important/);
  assert.match(fix, /\.header-filter-wrap,[\s\S]*?\.header-filter-button\s*\{[\s\S]*?height: 50px !important/);
  assert.match(fix, /\.search-submit-icon\.kejetia-ai-submit\s*\{[\s\S]*?width: 42px !important[\s\S]*?height: 42px !important/);
});

test("header action icons and labels are consistent and search contents cannot overlap", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Final header alignment: consistent action icons"));
  assert.match(fix, /\.messages-header-action,[\s\S]*?\.notification-trigger,[\s\S]*?\.account-header-action\s*\{[\s\S]*?flex: 0 0 64px !important/);
  assert.match(fix, /\.messages-head-icon > svg,[\s\S]*?\.notification-trigger > svg,[\s\S]*?\.account-avatar-fallback > svg\s*\{[\s\S]*?width: 20px !important[\s\S]*?height: 20px !important/);
  assert.match(fix, /\.messages-header-action > span:not\(\.messages-head-icon\),[\s\S]*?\.notification-trigger > span,[\s\S]*?\.account-profile-label\s*\{[\s\S]*?font-size: 12px !important[\s\S]*?text-overflow: ellipsis !important/);
  assert.match(fix, /\.search-bar\.kejetia-ai-search-bar input:not\(\[type="file"\]\)\s*\{[\s\S]*?flex: 1 1 0% !important[\s\S]*?min-width: 0 !important[\s\S]*?text-overflow: ellipsis !important/);
});

test("desktop header action order prioritizes Messages, Notifications, and Sign In after Filter", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Keep the requested action sequence"));
  assert.match(fix, /\.messages-header-action\s*\{\s*order: 1 !important/);
  assert.match(fix, /\.notification-wrap\s*\{\s*order: 2 !important/);
  assert.match(fix, /\.account-switcher-wrap\s*\{\s*order: 3 !important/);
});


test("search precedes Filter in the desktop flex breakpoint as requested", async () => {
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const breakpoint = css.slice(0, css.indexOf("/* Final production override: use the actual storefront/header ancestry."));
  assert.match(breakpoint, /\.header-main > \.search-bar\s*\{\s*order: 3 !important/);
  assert.match(breakpoint, /\.header-main > \.header-filter-wrap\s*\{\s*order: 4 !important/);
  const finalFix = css.slice(css.lastIndexOf("/* Keep AI search before Filter at the flex breakpoint too"));
  assert.match(finalFix, /\.search-bar\.kejetia-ai-search-bar\s*\{\s*order: 3 !important/);
  assert.match(finalFix, /\.header-filter-wrap\s*\{\s*order: 4 !important/);
});


test("category entry points use the single mega menu and selection clears its pin", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(home, /className="storefront-primary-nav"/, "legacy primary category navigation must remain absent");
  assert.doesNotMatch(home, /all-categories-wrap|setCategoryMenuOpen|categoryMenuOpen/, "obsolete category menu state and selectors must remain absent");
  const selectionStart = home.indexOf("const applyMegaMenuSelection = (query: string, category: string) => {");
  const selectionEnd = home.indexOf("\n\n  return (", selectionStart);
  const selection = home.slice(selectionStart, selectionEnd);
  assert.ok(selectionStart >= 0 && selectionEnd > selectionStart, "single category selection handler should exist");
  assert.match(selection, /setActiveCategory\(category\)/, "selection should apply the selected category");
  assert.match(selection, /setMegaMenuOpen\(false\)/, "selection should close the visible category menu");
  assert.match(selection, /pinnedDropdownsRef\.current\.delete\("megaCategories"\)/, "selection should clear the visible category menu pin");
  const openStart = home.indexOf("const openMegaCategoryMenu = () => {");
  const openEnd = home.indexOf("\n  const applyMegaMenuSelection", openStart);
  const openHandler = home.slice(openStart, openEnd);
  assert.ok(openStart >= 0 && openEnd > openStart, "shared category-menu opener should exist");
  assert.match(openHandler, /setMegaMenuOpen\(true\)/, "category opener should show the mega-menu");
  assert.match(openHandler, /pinnedDropdownsRef\.current\.add\("megaCategories"\)/, "category opener should pin the visible menu");
  assert.match(openHandler, /document\.querySelector\("\.kejetia-category-mega-wrap"\)\?\.scrollIntoView/, "category opener should scroll to the rendered mega-menu");
});

test("desktop homepage hero gives photography 60% of each card", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Homepage hero: give the product photography 60%");
  assert.notEqual(start, -1, "the final desktop hero image sizing override should exist");
  const fix = css.slice(start);
  assert.match(fix, /@media \(min-width: 761px\)[\s\S]*?\.fresh-home-card-image[\s\S]*?width: 60% !important/);
  assert.match(fix, /\.fresh-home-card-shade\s*\{\s*inset: 0 60% 0 0 !important/);
  assert.match(fix, /\.fresh-home-card-copy\s*\{[\s\S]*?width: 40% !important/);
});

test("desktop homepage hero keeps the 60% image clear of the 40% text panel", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Fix hero overlap: the text panel and color layer");
  assert.notEqual(start, -1, "the final hero overlap fix should exist");
  const fix = css.slice(start);
  assert.match(fix, /@media \(min-width: 1100px\)[\s\S]*?\.fresh-home-card-image\s*\{[\s\S]*?position: absolute !important;[\s\S]*?width: 60% !important;[\s\S]*?z-index: 0 !important/);
  assert.match(fix, /\.fresh-home-card-shade\s*\{[\s\S]*?left: 0 !important;[\s\S]*?width: 40% !important;[\s\S]*?z-index: 1 !important/);
  assert.match(fix, /\.fresh-home-card-copy\s*\{[\s\S]*?position: absolute !important;[\s\S]*?width: 40% !important;[\s\S]*?z-index: 2 !important/);
  assert.match(fix, /@media \(min-width: 761px\) and \(max-width: 1099px\)/);
});
