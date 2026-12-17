import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mobile homepage presents one featured carousel card at a time", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

  assert.equal((home.match(/className="fresh-home-hero"/g) || []).length, 1,
    "homepage should render one primary featured carousel");
  assert.match(home, /className="fresh-home-pagination"/);
  assert.match(css, /Mobile homepage repair: one featured card at a time and full-width, usable menus\./);
  assert.match(css, /\.fresh-home-pair\s*\{[\s\S]*?grid-template-columns: minmax\(0, 1fr\) !important/);
  assert.match(css, /\.fresh-home-card:nth-child\(n \+ 2\)\s*\{\s*display: none !important/);
  assert.match(css, /\.fresh-home-pagination\s*\{[\s\S]*?padding-top: 12px !important/);
});

test("mobile workspace and category menus remain full-width and inside the viewport", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

  assert.match(css, /\.workspace-menu-panel\s*\{[\s\S]*?position: fixed !important;[\s\S]*?left: 12px !important;[\s\S]*?right: 12px !important;[\s\S]*?max-height: calc\(100dvh - 132px\) !important/);
  assert.match(css, /\.kejetia-category-mega-menu\s*\{[\s\S]*?position: fixed !important;[\s\S]*?grid-template-columns: minmax\(112px, 34%\) minmax\(0, 1fr\) !important/);
  assert.match(css, /\.kejetia-category-sidebar,\s*html body main\.storefront-rebuild-v1 \.kejetia-category-mega-content/);
});


test("mobile premium promotion carousel displays one card at a time", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?campaign-premium-reference-grid \.campaign-premium-tile:nth-child\(n\+2\)\s*\{\s*display: none !important;/);
});

test("small orange text and announcement elements use contrast-safe colors", async () => {
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(globals, /--brand-orange-contrast:#9A430C/);
  assert.match(css, /Accessible mobile and announcement contrast recovery/);
  assert.match(css, /market-announcement-lane-primary \.market-announcement-promo-copy small\s*\{[\s\S]*?color: rgba\(255,255,255,\.94\) !important;/);
  assert.match(css, /market-announcement-service-detail\s*\{[\s\S]*?color: #171b24 !important;/);
  assert.match(css, /market-announcement-service-action\s*\{[\s\S]*?color: #171b24 !important;/);
});


test("homepage hero stays below the grey category bar and uses three premium pagination dots", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

  assert.match(home, /\[0, 1, 2\]\.map\(\(dotIndex\)/,
    "hero pagination should render exactly three dot controls");
  assert.match(home, /Math\.floor\(homeHeroIndex \* 3 \/ HOME_HERO_SLIDES\.length\)/,
    "the three dots should track the active carousel group");
  const finalHeroLayout = css.slice(css.lastIndexOf("Homepage hero separation and refined transition"));
  assert.match(finalHeroLayout, /\.trust-strip\.kejetia-benefits-strip\s*\{\s*margin-bottom: 0 !important;/,
    "grey category bar must not pull the carousel underneath itself");
  assert.match(finalHeroLayout, /\.fresh-home-hero\s*\{[\s\S]*?margin-top: 18px !important;[\s\S]*?padding-top: 0 !important;/,
    "hero should have clear separation below the category bar");
  assert.match(finalHeroLayout, /@keyframes fresh-home-card-arrive/);
  assert.match(finalHeroLayout, /@keyframes fresh-home-image-arrive/);
  assert.match(finalHeroLayout, /@media \(prefers-reduced-motion: reduce\)/);
});


test("support, messages, notifications and sign-in share aligned header control sizing", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const finalHeaderAlignment = css.slice(css.lastIndexOf("Header action alignment: Support"));
  assert.match(finalHeaderAlignment, /\.header-support-action,[\s\S]*?\.messages-header-action,[\s\S]*?\.notification-trigger,[\s\S]*?\.account-header-action/);
  assert.match(finalHeaderAlignment, /align-items: center !important;/);
  assert.match(finalHeaderAlignment, /flex: 0 0 19px !important;[\s\S]*?width: 19px !important;[\s\S]*?height: 19px !important;/);
  assert.match(finalHeaderAlignment, /font-size: 12px !important;[\s\S]*?line-height: 16px !important;/);
});
