import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const brandCss = await readFile(new URL("../src/app/kejetia-brand-lockup.css", import.meta.url), "utf8");
const globalCss = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
const homePage = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("homepage header exposes the official horizontal logo and accessible home link", () => {
  assert.match(homePage, /className="brand brand-logo-link brand-lockup-motion"/);
  assert.match(homePage, /aria-label="Kejetia Online Mall home"/);
  assert.match(homePage, /className="kejetia-official-logo"/);
  assert.match(homePage, /src="\/public:kejetia-onlinemall-original-logo\.PNG"/);
  assert.match(homePage, /alt="KEJETIA MARKET ONLINE SHOPPING MALL"/);
});

test("mobile brand lockup can use the available grid column without fixed-width clipping", () => {
  assert.match(globalCss, /\.header-main>\.brand\{width:clamp\(142px,40vw,166px\)!important\}/);
  assert.match(brandCss, /@media \(max-width: 760px\)\s*\{[\s\S]*?\.header-main > \.brand\.brand-logo-link\s*\{[\s\S]*?width: 100% !important;[\s\S]*?max-width: 100% !important;[\s\S]*?min-width: 0 !important;/);
  assert.match(brandCss, /\.header-main > \.brand\.brand-logo-link \.kejetia-brand-copy\s*\{[\s\S]*?flex: 1 1 auto !important;[\s\S]*?min-width: 0 !important;/);
});

test("narrow mobile widths retain the full wordmark and tagline without ellipsis", () => {
  assert.match(brandCss, /@media \(max-width: 360px\)/);
  assert.match(brandCss, /\.header-main > \.brand\.brand-logo-link \.kejetia-brand-wordmark\s*\{[\s\S]*?white-space: nowrap !important;[\s\S]*?text-overflow: clip !important;/);
  assert.match(brandCss, /\.header-main > \.brand\.brand-logo-link \.kejetia-brand-tagline\s*\{[\s\S]*?white-space: nowrap !important;/);
});


test("homepage responsive smoke widths prevent the logo and language selector from overflowing", () => {
  assert.match(globalCss, /@media \(max-width: 380px\)[\s\S]*?\.storefront-rebuild-v1 \.header-main > \.brand\.brand-logo-link[\s\S]*?width: min\(190px, calc\(100vw - 174px\)\) !important/);
  assert.match(globalCss, /@media \(min-width: 761px\) and \(max-width: 820px\)[\s\S]*?\.storefront-rebuild-v1 \.storefront-language-full\s*\{\s*display: none !important/);
  assert.match(globalCss, /\.storefront-rebuild-v1 \.storefront-nav-inner\s*\{[\s\S]*?min-width: 0 !important/);
});
