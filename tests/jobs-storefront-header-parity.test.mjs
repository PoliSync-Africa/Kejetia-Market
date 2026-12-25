import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
const storefront = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const sharedResponsive = await readFile(new URL("../src/app/marketplace-header-frame.css", import.meta.url), "utf8");

test("Jobs header reuses the storefront announcement components and official wordmark", () => {
  assert.match(storefront, /<MarketplaceAnnouncementMarquee\s+label="Marketplace announcements"/);
  assert.match(jobs, /<MarketplaceAnnouncementMarquee\s+label="Marketplace announcements"/);
  assert.match(jobs, /<MarketplaceAnnouncementPanel[\s\S]*?label="Marketplace services"/);
  assert.match(jobs, /src="\/kejetia-market-logo-1140\.webp"/);
  assert.match(jobs, /brand-logo-link/);
});

test("Jobs header exposes the storefront control labels, symbols, and menu interactions", () => {
  for (const label of ["Filter", "English", "Support", "Notifications", "Messages", "Sign in"]) {
    assert.ok(jobs.includes(label), `Expected Jobs header to retain the ${label} control label`);
  }
  assert.match(jobs, /className="[^"]*\bheader-filter-button\b/);
  assert.match(jobs, /className="[^"]*\bstorefront-language-button\b/);
  assert.match(jobs, /className="[^"]*\bheader-support-action\b/);
  assert.match(jobs, /className="[^"]*\bnotification-trigger\b/);
  assert.match(jobs, /className="[^"]*\bmessages-header-action\b/);
  assert.match(jobs, /className="[^"]*\baccount-header-action\b/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("workspace"\)\}/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("filter"\)\}/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("language"\)\}/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("support"\)\}/);
  assert.match(jobs, /event\.key === "Escape"/);
});

test("Jobs header preserves compact desktop and stacked mobile layouts with reduced-motion support", () => {
  assert.match(css, /grid-template-columns: 64px 250px minmax\(220px, 1fr\) 130px minmax\(620px, max-content\)/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: 44px minmax\(0,1fr\) 44px/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.marketplace-header-frame > \.market-announcement-carousel > \.market-announcement-lane-services/);
});

test("mobile Mall header allocates space for all six controls while Jobs keeps five", () => {
  assert.match(sharedResponsive, /\.header-main\.container > \.header-actions:has\(> \.saved-wrap\) \{ grid-template-columns:repeat\(6,minmax\(0,1fr\)\) !important; \}/);
  assert.match(sharedResponsive, /:is\(\.marketplace-header-main,\.header-main\.container\) > \.header-actions \{ display:grid !important; grid-template-columns:repeat\(5,minmax\(0,1fr\)\) !important;/);
});

test("Jobs and storefront use one shared header component and one session source", async () => {
  const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const header = await readFile(new URL("../src/components/MarketplaceHeader.tsx", import.meta.url), "utf8");
  const session = await readFile(new URL("../src/hooks/useMarketplaceSession.ts", import.meta.url), "utf8");
  const responsive = await readFile(new URL("../src/app/marketplace-header-frame.css", import.meta.url), "utf8");
  assert.match(jobs, /<MarketplaceHeader className="jobs-header-shell">/);
  assert.match(home, /<MarketplaceHeader>/);
  assert.doesNotMatch(jobs, /MarketplaceHeaderFrame/);
  assert.doesNotMatch(home, /MarketplaceHeaderFrame/);
  assert.match(header, /export default function MarketplaceHeader/);
  assert.match(session, /fetch\("\/api\/auth\/me"/);
  assert.match(jobs, /useMarketplaceSession/);
  assert.match(home, /useMarketplaceSession/);
  assert.match(responsive, /@media\s*\(max-width:\s*760px\)/);
  assert.match(responsive, /@media\s*\(max-width:\s*360px\)/);
  assert.match(responsive, /@media\s*\(min-width:\s*761px\)\s*and\s*\(max-width:\s*1099px\)/);
  assert.match(jobs, /Filter jobs/);
  assert.match(home, /Product filters/);
});


test("Mall and Jobs use the same messages control and signed-out return destination", async () => {
  const shared = await readFile(new URL("../src/components/MarketplaceMessagesLink.tsx", import.meta.url), "utf8");
  assert.match(jobs, /<MarketplaceMessagesLink authenticated=\{signedIn === true\}/);
  assert.match(storefront, /<MarketplaceMessagesLink[\s\S]*?authenticated=\{isAuthenticated\}/);
  assert.match(shared, /authenticated \? "\/messages" : "\/account\?returnTo=%2Fmessages"/);
  assert.match(shared, /children: ReactNode/);
  assert.match(jobs, /<MessageCircle size=\{19\} aria-hidden="true"\/><span>Messages<\/span><\/MarketplaceMessagesLink>/);
  assert.match(storefront, /messages-head-icon/);
});


test("Jobs hides only Mall category-rail variants and retains the shared header controls", async () => {
  assert.match(css, /body:has\(main\.jobs-page\)\s+:is\(\.trust-strip\.kejetia-benefits-strip,\s*\.kejetia-benefits-strip,\s*\.category-rail\)\s*\{\s*display:\s*none\s*!important;/);
  assert.match(jobs, /<MarketplaceHeader className="jobs-header-shell">/);
  assert.match(jobs, /className="jobs-announcement market-announcement-carousel"/);
  assert.match(jobs, /className="container header-main marketplace-header-main jobs-mall-header"/);
  assert.match(jobs, /className="header-actions jobs-mall-header-links"/);
  assert.doesNotMatch(jobs, /className="[^"]*\btrust-strip\b[^"]*"/, "Jobs must not render the Mall-only category strip itself");
  assert.match(storefront, /className="trust-strip kejetia-benefits-strip"/, "Mall category navigation must remain rendered");
});


test("Jobs uses the exact shared two-lane announcement header, without a duplicate AI row", () => {
  assert.match(jobs, /<MarketplaceHeader className="jobs-header-shell">/);
  assert.match(jobs, /className="jobs-announcement market-announcement-carousel"/);
  assert.match(jobs, /className="market-announcement-lane-services"/);
  assert.doesNotMatch(jobs, /className="jobs-ai-strip"/, "Jobs must not add a third, oversized AI strip");
  assert.match(css, /jobs-announcement\.market-announcement-carousel[\s\S]*?grid-template-rows:\s*48px 50px\s*!important/);
  assert.match(jobs, /className="container header-main marketplace-header-main jobs-mall-header"/);
  assert.match(jobs, /className="search-bar kejetia-ai-search-bar jobs-mall-header-search"/);
  assert.match(jobs, /search-add-button/);
  assert.match(jobs, /search-microphone-button/);
  assert.match(jobs, /search-submit-icon kejetia-ai-submit/);
  assert.match(jobs, /className="header-actions jobs-mall-header-links"/);
  assert.match(jobs, /className="storefront-country-flag" role="img" aria-label="Ghana flag"/);
  assert.match(css, /\.marketplace-header-frame/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*grid-template-areas:\s*"menu logo filter" "search search search" "actions actions actions"/);
  assert.match(storefront, /<MarketplaceHeader>/, "The Mall source remains unchanged");
});


test("Jobs header geometry matches the Mall rails and remains scoped away from the Mall", () => {
  assert.match(jobs, /className="jobs-announcement market-announcement-carousel"/);
  assert.doesNotMatch(jobs, /className="jobs-ai-strip"/);
  const finalCss = css.slice(css.lastIndexOf("/* Jobs header geometry is owned by the shared MarketplaceHeader frame."));
  assert.match(finalCss, /jobs-announcement\.market-announcement-carousel[\s\S]*?grid-template-rows:48px 50px!important/);
  assert.match(finalCss, /grid-template-columns:40px 165px minmax\(220px,1fr\) 112px max-content!important/);
  assert.match(finalCss, /grid-template-rows:98px!important;[\s\S]*?height:98px!important/);
  assert.match(finalCss, /@media \(max-width:760px\)[\s\S]*?grid-template-columns:40px minmax\(0,1fr\) 44px!important/);
  assert.doesNotMatch(finalCss, /^\.marketplace-header-frame/m, "New geometry rules must stay scoped to the Jobs page");
  assert.match(storefront, /<MarketplaceHeader>/, "The Mall implementation remains unchanged");
});


test("Jobs announcement controls stay inside the compact dark service rail", () => {
  const guard = css.slice(css.lastIndexOf("/* Final parity guard"));
  assert.match(guard, /market-announcement-panel \{[\s\S]*?height: 50px !important/);
  assert.match(guard, /market-announcement-previous \{[\s\S]*?left: 18px !important/);
  assert.match(guard, /market-announcement-next \{[\s\S]*?right: 54px !important/);
  assert.match(guard, /market-announcement-playback \{[\s\S]*?right: 12px !important/);
  assert.match(guard, /marketplace-header-main\.jobs-mall-header \{[\s\S]*?height: 100px !important/);
  assert.match(guard, /@media \(max-width: 760px\)[\s\S]*?market-announcement-panel \{[\s\S]*?padding: 0 50px !important/);
});


test("Jobs announcement carousel positions active slides inside the fixed-height service rail", () => {
  const cssTail = css.slice(css.lastIndexOf("/* Carousel slide positioning parity"));
  assert.match(cssTail, /market-announcement-stage \{[\s\S]*?position: relative !important/);
  assert.match(cssTail, /market-announcement-frame \{[\s\S]*?position: absolute !important;[\s\S]*?inset: 0 !important/);
  assert.match(cssTail, /market-announcement-frame\.is-active \{[\s\S]*?visibility: visible !important;[\s\S]*?opacity: 1 !important/);
  assert.match(cssTail, /market-announcement-panel \{[\s\S]*?height: 50px !important/);
  assert.match(cssTail, /market-announcement-control:focus-visible \{[\s\S]*?outline: 2px solid #F36F21 !important/);
});


test("Jobs top announcement marquee explicitly preserves the Mall orange brand rail", () => {
  const cssTail = css.slice(css.lastIndexOf("/* Last-mile parity override"));
  assert.match(cssTail, /market-announcement-carousel > \.kj-announcement-marquee[\s\S]*?background-color: #F36F21 !important/);
  assert.match(cssTail, /market-announcement-carousel > \.market-announcement-lane-primary[\s\S]*?background-color: #F36F21 !important/);
  assert.match(cssTail, /kj-marquee-item \{[\s\S]*?background-color: transparent !important;[\s\S]*?color: #fff !important/);
});


test("Jobs tablet header keeps a compact 100px nav and Mall-order utility actions", () => {
  const cssTail = css.slice(css.lastIndexOf("/* Desktop-width tablet parity"));
  assert.match(cssTail, /grid-template-rows: 44px 40px !important/);
  assert.match(cssTail, /height: 100px !important;[\s\S]*?min-height: 100px !important/);
  assert.match(cssTail, /\.jobs-mall-header-links \{[\s\S]*?direction: ltr !important;[\s\S]*?flex-wrap: nowrap !important/);
  assert.match(cssTail, /jobs-language-menu \{ order: 1 !important/);
  assert.match(cssTail, /header-support-menu-wrap \{ order: 2 !important/);
  assert.match(cssTail, /messages-header-action \{ order: 3 !important/);
  assert.match(cssTail, /notification-trigger \{ order: 4 !important/);
  assert.match(cssTail, /account-header-action \{ order: 5 !important/);
});


test("Jobs mirrors the Mall header with a compact secondary jobs navigation rail", () => {
  assert.match(jobs, /className="jobs-secondary-nav"/);
  assert.match(jobs, /className="jobs-secondary-nav__primary"/);
  for (const label of ["Job Categories", "Full-time", "Part-time", "Remote", "Internship", "Contract", "Shopping Mall"]) {
    assert.ok(jobs.includes(label), `Expected Jobs secondary navigation to include ${label}`);
  }
  assert.match(css, /\.jobs-secondary-nav\s*\{[\s\S]*?background:\s*#66717b/i);
  assert.match(css, /\.jobs-secondary-nav__primary\s*\{[\s\S]*?background:\s*#f36f21/i);
  assert.match(css, /\.jobs-secondary-nav\s*\{[\s\S]*?height:\s*62px/i);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.jobs-secondary-nav/);
});


test("Jobs desktop header matches Mall dimensions, search treatment and action order", () => {
  const finalCss = css.slice(css.lastIndexOf("/* Mall-reference secondary rail"));
  assert.match(finalCss, /grid-template-columns:\s*64px 200px minmax\(280px, 1fr\) 130px minmax\(480px, auto\)/);
  assert.match(finalCss, /height:\s*100px !important/);
  assert.match(finalCss, /\.jobs-mall-header-search\s*\{[\s\S]*?height:\s*72px !important;[\s\S]*?border-radius:\s*40px !important/);
  assert.match(finalCss, /\.jobs-mall-header-search \.search-submit-icon\s*\{[\s\S]*?width:\s*56px !important;[\s\S]*?border-radius:\s*50% !important;[\s\S]*?background:\s*#F36F21 !important/);
  assert.match(finalCss, /\.jobs-mall-header-links \.jobs-profile-action\s*\{[\s\S]*?background:\s*transparent !important/);
  assert.match(finalCss, /@media\s*\(max-width:\s*760px\)[\s\S]*?grid-template-areas:\s*"menu logo filter" "search search search" "actions actions actions"/);
});


test("Jobs mobile utility actions use four equal-width slots below the language row", () => {
  const finalCss = css.slice(css.lastIndexOf("/* Final Mall-reference header parity"));
  assert.match(finalCss, /grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\) !important/);
  assert.match(finalCss, /jobs-mall-header-links > \.jobs-language-menu\s*\{[\s\S]*?grid-column:\s*1 \/ -1 !important/);
});


test("Jobs announcement rail opts into shared frame styling without changing Mall markup", async () => {
  const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  assert.match(jobs, /className="jobs-announcement market-announcement-carousel"/);
  assert.match(css, /\.market-announcement-carousel[\s\S]*?background:\s*#F36F21 !important/);
  assert.match(css, /\.market-announcement-carousel > \.market-announcement-lane-services[\s\S]*?background:\s*#202124 !important/);
  assert.match(home, /MarketplaceHeader/);
});


test("Jobs header container is normalized at tablet and mobile breakpoints", () => {
  const finalCss = css.slice(css.lastIndexOf("/* Container normalization for the Jobs-only shared header"));
  assert.match(finalCss, /@media\s*\(min-width:\s*761px\) and \(max-width:\s*1199px\)[\s\S]*?max-width:\s*none !important;[\s\S]*?grid-template-areas:\s*"menu logo search filter" "actions actions actions actions"/);
  assert.match(finalCss, /@media\s*\(max-width:\s*760px\)[\s\S]*?max-width:\s*none !important;[\s\S]*?jobs-mall-header-links/);
});


test("Jobs secondary rail stays within desktop viewport and preserves mobile scrolling", () => {
  const finalCss = css.slice(css.lastIndexOf("/* Keep the Jobs secondary rail aligned to the viewport"));
  assert.match(finalCss, /@media\s*\(min-width:\s*761px\)[\s\S]*?\.jobs-page \.jobs-secondary-nav[\s\S]*?width:\s*100vw !important;[\s\S]*?max-width:\s*100vw !important/);
  assert.match(finalCss, /grid-template-columns:\s*minmax\(190px, 214px\) repeat\(5, minmax\(0, 1fr\)\) minmax\(150px, 180px\)/);
  assert.match(finalCss, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.jobs-page \.jobs-secondary-nav[\s\S]*?width:\s*100% !important;[\s\S]*?margin-left:\s*0 !important/);
});


test("Jobs header uses Mall-sized announcement bands and keeps the job rail inside the shared sticky header", async () => {
  const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  assert.match(jobs, /className="jobs-announcement market-announcement-carousel"/);
  assert.match(jobs, /<MarketplaceHeader className="jobs-header-shell">[\s\S]*?<nav className="jobs-secondary-nav"/);
  assert.match(jobs, /<nav className="jobs-secondary-nav"[\s\S]*?<\/nav>\s*<\/MarketplaceHeader>/);
  const finalCss = css.slice(css.lastIndexOf("/* Jobs header geometry is owned by the shared MarketplaceHeader frame."));
  assert.match(finalCss, /grid-template-rows:\s*48px 50px\s*!important;[\s\S]*?height:\s*98px\s*!important/);
  assert.match(finalCss, /grid-template-rows:\s*98px\s*!important;[\s\S]*?height:\s*98px\s*!important/);
  assert.match(finalCss, /@media \(max-width:\s*760px\)[\s\S]*?grid-template-rows:\s*60px 48px 46px/);
});


test("Jobs announcement lanes span the viewport and medium-desktop controls retain usable width", async () => {
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("/* Follow-up: prevent the announcement grid"));
  assert.match(fix, /jobs-announcement\.market-announcement-carousel\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) !important/);
  assert.match(fix, /market-announcement-lane-services[\s\S]*?grid-column:\s*1 \/ -1 !important/);
  assert.match(fix, /@media \(min-width: 1000px\) and \(max-width: 1499px\)[\s\S]*?grid-template-columns: 40px 130px minmax\(180px, 1fr\) 96px minmax\(300px, 340px\) !important/);
  assert.match(fix, /@media \(min-width: 761px\) and \(max-width: 999px\)[\s\S]*?grid-template-areas: "menu logo search filter" "actions actions actions actions" !important/);
});


test("Jobs header applies the Mall-matched desktop geometry without touching Mall styles", async () => {
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  const applied = css.slice(css.lastIndexOf("/* Apply the approved Mall-matched header geometry"));
  assert.match(applied, /marketplace-header-frame,[\s\S]*?width:\s*100% !important/);
  assert.match(applied, /grid-template-columns:\s*minmax\(0, 1fr\) !important/);
  assert.match(applied, /@media \(min-width: 1100px\)[\s\S]*?grid-template-areas: "menu logo search filter actions" !important/);
  assert.match(applied, /grid-template-rows:\s*98px !important/);
  assert.match(applied, /@media \(min-width: 761px\) and \(max-width: 1099px\)[\s\S]*?grid-template-areas: "menu logo search filter" "actions actions actions actions" !important/);
});


test("Jobs header reference match keeps both announcement bars full width and the Mall-style action order", async () => {
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  const finalCss = css.slice(css.lastIndexOf("/* FINAL reference-match pass: Jobs header only."));
  assert.match(finalCss, /grid-template-rows:\s*48px 50px !important/);
  assert.match(finalCss, /\.market-announcement-lane-services[\s\S]*?grid-column:\s*1 \/ -1 !important[\s\S]*?width:\s*100% !important/);
  assert.match(finalCss, /grid-template-areas:\s*"menu logo search filter actions" !important/);
  assert.match(finalCss, /grid-template-columns:\s*44px 180px minmax\(220px, 1fr\) 130px minmax\(500px, 620px\) !important/);
  assert.match(finalCss, /\.jobs-secondary-nav[\s\S]*?background:\s*#66727C !important/);
});


test("Jobs live-header repair gives search flexible space and keeps all five action groups visible", async () => {
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  const repair = css.slice(css.lastIndexOf("/* Jobs-only repair based on live DOM measurements"));
  assert.match(repair, /grid-template-areas: "menu logo search filter actions" !important/);
  assert.match(repair, /grid-template-columns: 40px minmax\(0, 1fr\) 36px 48px !important/);
  assert.match(repair, /\.jobs-mall-header-search > input[\s\S]*?width: 100% !important[\s\S]*?min-width: 0 !important/);
  assert.match(repair, /\.jobs-mall-header-links[\s\S]*?display: flex !important[\s\S]*?justify-content: space-between !important/);
  assert.match(repair, /\.jobs-secondary-nav[\s\S]*?grid-template-columns: minmax\(210px, 1\.25fr\) repeat\(5, minmax\(105px, 1fr\)\) minmax\(150px, 1\.1fr\) !important/);
  assert.match(repair, /@media \(max-width: 760px\)[\s\S]*?grid-template-areas: "menu logo" "search search" "filter actions" !important/);
});

test("Jobs desktop header keeps pause button opaque, Notifications untruncated, and action order locked", async () => {
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  const polish = css.slice(css.lastIndexOf("/* All-devices Jobs header polish (follow-up to #1231 and #1232):"));
  assert.match(polish, /\.kj-marquee-viewport\s*\{[\s\S]*?padding-right:\s*46px !important/);
  assert.match(polish, /\.kj-marquee-playback\s*\{[\s\S]*?background:\s*#D95E16 !important/);
  assert.match(polish, /\.notification-trigger\s*\{[\s\S]*?order:\s*4 !important;[\s\S]*?min-width:\s*76px !important;[\s\S]*?max-width:\s*none !important/);
  assert.match(polish, /\.jobs-language-menu\s*\{[\s\S]*?order:\s*1 !important/);
  assert.match(polish, /\.header-support-menu-wrap\s*\{[\s\S]*?order:\s*2 !important/);
  assert.match(polish, /\.messages-header-action\s*\{[\s\S]*?order:\s*3 !important/);
  assert.match(polish, /\.account-header-action\s*\{[\s\S]*?order:\s*5 !important/);
  assert.match(polish, /@media \(min-width: 1280px\)[\s\S]*?minmax\(260px, 1fr\) 120px minmax\(430px, 472px\) !important/);
});


test("Jobs header uses the live-measured Mall dimensions and single-row layout", () => {
  const tail = css.slice(css.lastIndexOf("/* Exact live-measured Shopping Mall header parity"));
  assert.match(tail, /height:\s*64px !important/);
  assert.match(tail, /height:\s*32px !important/);
  assert.match(tail, /grid-template-areas:\s*"menu logo search filter actions" !important/);
  assert.match(tail, /grid-template-rows:\s*46px !important/);
  assert.match(tail, /\.jobs-secondary-nav \{[\s\S]*?height:\s*40px !important/);
  assert.match(tail, /@media \(max-width:\s*760px\)[\s\S]*?height:\s*116px !important/);
  assert.match(tail, /@media \(max-width:\s*760px\)[\s\S]*?\.jobs-secondary-nav \{[\s\S]*?display:\s*none !important/);
  assert.match(tail, /width:\s*120px !important;[\s\S]*?height:\s*40px !important/);
});

test("Jobs shows header labels from 1152px, links to Shopping Mall, and matches Mall mobile actions and footer", async () => {
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(jobs, /<Link href="\/" className="jobs-secondary-nav__search" aria-label="Go to Shopping Mall">/);
  assert.match(css, /@media \(min-width: 1152px\) and \(max-width: 1279px\)/);
  assert.match(css, /content: "EN";/);
  assert.match(css, /header-support-menu-wrap \{\s*order: 3 !important;/);
  assert.match(globals, /\* Exact Shopping Mall footer parity for Jobs/);
  assert.match(globals, /\.kejetia-payment-mtn \{\s*background: #ffcb05 !important;/);
});

test("Jobs uses one filter surface instead of duplicated employment-category rails", async () => {
  const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  assert.doesNotMatch(jobs, /className="jobs-listing-tabs"/, "Employment filters must not be duplicated as a second category rail");
  assert.doesNotMatch(jobs, /const \[listingTab, setListingTab\]/, "The advanced employment filter controls must be the single source of truth");
  assert.match(jobs, /value=\{employmentTypeFilter\}/);
  assert.match(jobs, /value=\{workplaceFilter\}/);
  assert.match(css, /\.jobs-advanced-filters[\s\S]*?min-width:\s*0/);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.jobs-advanced-filters/);
});

test("announcement carousel supports pointer flicks as well as touch and explicit controls", async () => {
  const panel = await readFile(new URL("../src/components/MarketplaceAnnouncementPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /onPointerDown=\{handlePointerDown\}/);
  assert.match(panel, /onPointerUp=\{handlePointerUp\}/);
  assert.ok(panel.includes("aria-label={`Previous: ${lowerLabel}`}"));
  assert.ok(panel.includes("aria-label={`Next: ${lowerLabel}`}"));
  assert.match(panel, /setPointerCapture/);
});


test("Mall category menu opens on hover/click and a click closes an already-open menu", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /onMouseEnter=\{\(\) => setMegaMenuOpen\(true\)\}/);
  assert.match(home, /const nextOpen = !megaMenuOpen;/);
  assert.doesNotMatch(home, /const shouldClose = megaMenuOpen && pinnedDropdownsRef\.current\.has\("megaCategories"\)/);
});


test("Jobs quick filter rail matches the seven-option reference and remains horizontally touch-scrollable", async () => {
  const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
  assert.match(jobs, /aria-label="Quick job filters"/);
  for (const label of ["All Jobs", "Full-time", "Part-time", "Remote", "Internship", "Contract", "Freelance"]) {
    assert.ok(jobs.includes(">" + label + "</span>"), "Missing quick filter " + label);
  }
  assert.match(css, /grid-template-columns:repeat\(7,minmax\(0,1fr\)\)!important/);
  assert.match(css, /@media \(max-width:760px\)[\s\S]*?scroll-snap-type:x proximity!important/);
  assert.match(css, /jobs-secondary-nav__primary:not\(\.is-active\)/);
});
