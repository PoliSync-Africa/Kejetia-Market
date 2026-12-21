import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const panel = readFileSync(new URL("../src/components/MarketplaceAnnouncementPanel.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
const layer = css.slice(css.indexOf("Header redesign — single authoritative layer."));

test("desktop header renders controls in the approved order without Wishlist", () => {
  const start = home.indexOf('<div className={mobileMenu ? "container header-main workspace-menu-is-open"');
  const end = home.indexOf('<section className="trust-strip kejetia-benefits-strip"', start);
  const row = home.slice(start, end);
  const order = [
    'className="workspace-menu-row"',
    'className="brand brand-logo-link',
    'className="search-bar kejetia-ai-search-bar"',
    'className="header-filter-wrap"',
    'className="storefront-language-wrap"',
    'className="header-support-menu-wrap"',
    'className="header-action messages-header-action"',
    'className="notification-wrap"',
    'className="account-switcher-wrap"',
  ].map((marker) => row.indexOf(marker));
  assert.ok(order.every((index) => index >= 0), "every header control should exist");
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.doesNotMatch(row, /wishlist-head|wishlist-action-label/);
  assert.match(row, /className="saved-panel" role="dialog"/, "saved items panel stays available for the workspace menu link");
});

test("each announcement panel owns its hover, focus, touch and playback state", () => {
  assert.match(panel, /function AnnouncementPanel\(/);
  for (const state of ["setHovered", "setFocusWithin", "setTouching", "setPlaying", "setSlide"]) {
    assert.match(panel.slice(panel.indexOf("function AnnouncementPanel(")), new RegExp(`const \\[\\w+, ${state}\\] = useState`));
  }
  assert.match(panel, /prefers-reduced-motion: reduce/);
  assert.match(panel, /onMouseEnter=\{\(\) => setHovered\(true\)\}/);
  assert.match(panel, /onMouseLeave=\{\(\) => setHovered\(false\)\}/);
  assert.match(panel, /onTouchEnd=\{handleTouchEnd\}/);
  assert.match(panel, /event\.key === "ArrowLeft"[\s\S]*?event\.key === "ArrowRight"/);
  assert.match(panel, /\$\{playing \? "Pause" : "Play"\}/);
  assert.match(home, /<MarketplaceAnnouncementMarquee\s+label="Marketplace announcements"/);
  assert.doesNotMatch(home, /market-announcement-promo-clone|market-announcement-service-clone/);
});

test("announcement lanes keep a fixed height and slide inside their own stage", () => {
  assert.match(layer, /\.market-announcement-carousel \{[^}]*height: 64px !important;[^}]*overflow: hidden !important/);
  assert.match(layer, /\.market-announcement-stage \{[^}]*overflow: hidden !important/);
  assert.match(layer, /@keyframes kejetia-panel-enter-next/);
  assert.match(layer, /prefers-reduced-motion: reduce\) \{\s*main[^{]*\.market-announcement-frame \{ animation: none !important/);
});

test("search and Filter share one compact height with a small AI action", () => {
  assert.match(home, /className="search-submit-icon kejetia-ai-submit"[^>]*><Sparkles size=\{18\}/);
  assert.match(layer, /\.search-bar\.kejetia-ai-search-bar \{\s*height: 46px !important/);
  assert.match(layer, /\.header-filter-button \{\s*width: auto !important;[^}]*height: 46px !important/);
  assert.match(layer, /\.kejetia-ai-submit \{\s*flex: 0 0 36px !important; width: 36px !important/);
  assert.match(layer, /grid-template-areas: "menu logo search filter actions" !important;\s*height: 64px !important/);
});

test("category bar keeps equal-height geometry and an orange Categories button", () => {
  assert.match(layer, /section\.trust-strip\.kejetia-benefits-strip,[^{]*\{[^}]*height: 40px !important;[^}]*background: #E5E7EB !important/);
  assert.match(layer, /\.kejetia-category-mega-wrap,[^{]*\.kejetia-category-mega-trigger \{[^}]*height: 40px !important;[^}]*margin: 0 !important/);
  assert.match(layer, /\.kejetia-category-mega-trigger \{[^}]*background: var\(--storefront-orange\) !important/);
});


test("desktop category bar uses Shark grey in the final imported stylesheet", () => {
  const finalDesktopRules = layer.slice(layer.lastIndexOf("Final desktop-only color correction"));
  assert.match(finalDesktopRules, /@media \\(min-width: 761px\\)/);
  assert.match(finalDesktopRules, /section\\.trust-strip\\.kejetia-benefits-strip,[\\s\\S]*?background-color: #697079 !important/);
  assert.match(finalDesktopRules, /container\\.trust-inner[\\s\\S]*?background-color: #697079 !important/);
  assert.match(finalDesktopRules, /kejetia-category-mega-trigger[\\s\\S]*?background: #F36F21 !important/);
});
