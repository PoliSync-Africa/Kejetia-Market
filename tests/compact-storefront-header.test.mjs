import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

function relativeLuminance(hex) {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

test("compact storefront header keeps desktop controls on one line", () => {
  assert.match(css, /@media \(min-width: 1100px\)[\s\S]*?\.header-main\.container\s*\{[\s\S]*?flex-wrap:\s*nowrap/);
  assert.match(css, /\.header-main > \.search-bar\s*\{[\s\S]*?flex:\s*1 1 320px/);
  assert.match(css, /\.header-main > \.header-actions\s*\{[\s\S]*?flex-wrap:\s*nowrap/);
});

test("compact header hides repetitive desktop announcement lanes but retains categories", () => {
  assert.match(css, /\.market-announcement-lane\s*\{\s*display:\s*none/);
  assert.match(css, /\.kejetia-benefits-strip \.kejetia-category-mega-wrap\s*\{[\s\S]*?display:\s*flex/);
});

test("compact header is imported after existing storefront overrides", () => {
  assert.match(layout, /import "\.\/storefront-stability-fixes\.css";\s*import "\.\/compact-storefront-header\.css";/);
});

test("mobile keeps a responsive multi-row header", () => {
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.market-announcement-lane-primary/);
  assert.match(css, /\.market-announcement-lane-services\s*\{\s*display:\s*none/);
});


test("medium desktop widths override stability wrapping and keep all header controls on one row", () => {
  assert.match(css, /@media \(min-width: 761px\) and \(max-width: 1400px\)[\s\S]*?\.header-main\.container\s*\{[\s\S]*?flex-wrap:\s*nowrap/);
  assert.match(css, /@media \(min-width: 761px\) and \(max-width: 1400px\)[\s\S]*?\.header-main > \.header-actions\s*\{[\s\S]*?flex-wrap:\s*nowrap/);
});


test("final header overrides restore two square announcement lanes and compact labelled actions", () => {
  const finalRules = css.slice(css.lastIndexOf("Final header refinement"));
  assert.match(finalRules, /market-announcement-carousel\s*\{[\s\S]*?height: 72px !important;[\s\S]*?border-radius: 0 !important/);
  assert.match(finalRules, /market-announcement-lane-primary[\s\S]*?background: #f36f21 !important/);
  assert.match(finalRules, /market-announcement-lane-services[\s\S]*?background: #111111 !important/);
  assert.match(finalRules, /header-main\.container\s*\{[\s\S]*?height: 56px !important/);
  assert.match(finalRules, /header-action > span:not\(\.messages-head-icon\)[\s\S]*?display: inline !important/);
  assert.match(finalRules, /header-actions \.header-action svg[\s\S]*?width: 16px !important/);
});

test("the active Categories strip is not hidden as a legacy section", () => {
  const polish = readFileSync(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(polish, /\.storefront-rebuild-v1 > \.homepage-paid-promotions,[\s\S]*?\.storefront-rebuild-v1 > \.category-rail\s*\{\s*display: none !important;/);
  assert.doesNotMatch(polish, /\.storefront-rebuild-v1 > \.category-rail,\s*\.storefront-rebuild-v1 > \.trust-strip\s*\{\s*display: none !important;/);
  assert.match(polish, /\.storefront-rebuild-v1 > \.trust-strip\.kejetia-benefits-strip\s*\{[\s\S]*?display: flex !important;[\s\S]*?background-color: #e5e7eb !important;/);
});


test("final premium CSS keeps the grey Categories strip directly below the header", () => {
  const polish = readFileSync(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const finalStripRules = polish.slice(polish.lastIndexOf("FINAL OVERRIDE: keep the grey Categories strip"));
  assert.match(finalStripRules, /\.trust-strip\.kejetia-benefits-strip\s*\{[\s\S]*?height: 28px !important;[\s\S]*?margin: 0 !important;[\s\S]*?background: #e5e7eb !important/);
  assert.match(finalStripRules, /\.trust-inner\s*\{[\s\S]*?height: 28px !important;[\s\S]*?background-color: #e5e7eb !important/);
  assert.match(finalStripRules, /\.kejetia-category-mega-trigger\s*\{[\s\S]*?height: 28px !important;[\s\S]*?background: #f36f21 !important/);
});


test("desktop search tools use non-overlapping fixed-width controls", () => {
  const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  assert.match(css, /grid-template-areas: "menu logo filter search actions"/);
  assert.match(css, /\.header-main > \.search-bar > input:not\(\[type="file"\]\)\s*\{[\s\S]*?flex: 1 1 0 !important;[\s\S]*?min-width: 0 !important;/);
  assert.match(css, /\.header-main > \.search-bar > \.search-tool-button[\s\S]*?flex: 0 0 36px !important;/);
  assert.match(css, /\.header-main > \.search-bar > \.search-submit-icon\s*\{[\s\S]*?flex: 0 0 42px !important;/);
});

test("Categories strip remains visible in normal flow beneath the header", () => {
  const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const stripRules = css.slice(css.lastIndexOf("Keep the Categories strip in normal document flow"));
  assert.match(stripRules, /section\.trust-strip\.kejetia-benefits-strip\s*\{[\s\S]*?display: block !important;[\s\S]*?visibility: visible !important;[\s\S]*?height: 28px !important;[\s\S]*?background-color: #e5e7eb !important;/);
});


test("final override wins over platform design system desktop header flex rule", () => {
  const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const finalRules = css.slice(css.lastIndexOf("Highest-priority header correction"));
  assert.match(finalRules, /html body \.storefront-rebuild-v1 \.header \.header-main\.container\s*\{[\s\S]*?display: grid !important;[\s\S]*?grid-template-areas: "menu logo filter search actions" !important;/);
  assert.match(finalRules, /html body main\.storefront-rebuild-v1 > section\.trust-strip\.kejetia-benefits-strip\s*\{[\s\S]*?display: block !important;[\s\S]*?visibility: visible !important;[\s\S]*?background-color: #e5e7eb !important;/);
});

test("grey strip keeps Categories without duplicating the category carousel", () => {
  const source = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /<nav className="kejetia-category-links" aria-label="Browse product categories">/);
  assert.match(source, /<section className="category-rail" aria-label="Shop by category">/);
  assert.match(source, /<span>Categories<\/span>/);
  assert.doesNotMatch(source, /<span>More<\/span>/);
});


test("Categories strip is structurally inside the sticky header and directly follows its navigation", () => {
  const source = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const headerOpen = source.indexOf("<MarketplaceHeader>");
  const headerClose = source.indexOf("</MarketplaceHeader>", headerOpen);
  const stripStart = source.indexOf('<section className="trust-strip kejetia-benefits-strip"', headerOpen);
  const stripEnd = source.indexOf("</section>", stripStart);
  const heroStart = source.indexOf('<section className="fresh-home-hero"', stripEnd);
  assert.ok(headerOpen >= 0 && headerClose > headerOpen, "header element must exist");
  assert.ok(stripStart > headerOpen && stripStart < headerClose, "Categories strip must be inside the sticky header");
  assert.ok(stripEnd < headerClose && heroStart > headerClose, "Categories strip must precede the hero and remain inside the header");
});

test("structural Categories strip styles target the header child and bound desktop search tracks", () => {
  const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const rules = css.slice(css.lastIndexOf("Structural header correction"));
  assert.match(rules, /header\.header > section\.trust-strip\.kejetia-benefits-strip\s*\{[\s\S]*?display: block !important;[\s\S]*?height: 28px !important;[\s\S]*?background-color: #e5e7eb !important;/);
  assert.match(css, /grid-template-columns: 42px 165px minmax\(300px, 1fr\) 110px minmax\(340px, 420px\) !important;/);
  assert.match(css, /grid-template-areas: "menu logo search filter actions"/);
});


test("approval preview uses one final desktop header order and consistent 50px search/filter controls", () => {
  const finalRules = css.slice(css.lastIndexOf("Approval preview: one authoritative desktop header layout"));
  assert.ok(finalRules.length > 0, "approval preview override should be present");
  assert.match(finalRules, /grid-template-areas: "menu logo search filter actions" !important/);
  assert.match(finalRules, /\.search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?height: 50px !important/);
  assert.match(finalRules, /\.header-filter-wrap\s*\{[\s\S]*?height: 50px !important/);
  assert.match(finalRules, /\.header-actions > \.messages-header-action \{ order: 1 !important/);
  assert.match(finalRules, /\.header-actions > \.notification-wrap \{ order: 2 !important/);
  assert.match(finalRules, /\.header-actions > \.account-switcher-wrap \{ order: 3 !important/);
  assert.match(finalRules, /\.header-actions \.messages-header-action,[\s\S]*?\.account-header-action\s*\{[\s\S]*?width: 58px !important/);
});


test("Shark grey category bar preserves the orange Categories action", () => {
  const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");
  const sharkRules = css.slice(css.lastIndexOf("Shark grey category bar color"));
  assert.match(sharkRules, /section\.trust-strip\.kejetia-benefits-strip[\s\S]*?background:\s*#697079 !important/);
  assert.match(sharkRules, /trust-inner[\s\S]*?background-color:\s*#697079 !important/);
  assert.match(sharkRules, /kejetia-category-links[\s\S]*?background:\s*transparent !important/);
  assert.match(sharkRules, /kejetia-category-mega-trigger[\s\S]*?background:\s*#F36F21 !important/);
});


test("desktop category bar uses Shark grey while preserving the orange Categories button", () => {
  const desktopRules = css.slice(css.lastIndexOf("Desktop-only correction: keep the full category navigation bar in Shark grey"));
  assert.match(desktopRules, /@media \(min-width: 761px\)/);
  assert.match(desktopRules, /background(?:-color)?: #697079 !important/);
  assert.match(desktopRules, /kejetia-category-mega-trigger\s*\{[\s\S]*?background: #F36F21 !important/);
});


test("desktop category labels use white on Shark grey and charcoal on brand orange for WCAG AA", () => {
  const whiteTextRules = css.slice(css.lastIndexOf("Desktop category labels must contrast clearly"));
  assert.match(whiteTextRules, /\.trust-strip\.kejetia-benefits-strip,[\s\S]*?color: #ffffff !important/);
  assert.match(whiteTextRules, /\.kejetia-category-mega-trigger[\s\S]*?color: #202124 !important/);
  assert.match(whiteTextRules, /background: #F36F21 !important/);
  assert.ok(contrastRatio("#202124", "#F36F21") >= 4.5, "charcoal text on brand orange must meet WCAG AA");
});
