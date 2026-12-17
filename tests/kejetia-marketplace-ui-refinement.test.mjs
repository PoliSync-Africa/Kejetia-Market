import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const globals = read("../src/app/globals.css");
const designTokens = read("../src/app/platform-design-system.css");
const finalStyles = read("../src/app/square-header-rails.css");
const home = read("../src/app/HomePageClient.tsx");

test("approved marketplace palette uses exact brand, charcoal and action-green tokens", () => {
  assert.match(globals, /--brand-orange:#F36F21/);
  assert.match(globals, /--brand-orange-rgb:243,111,33/);
  assert.match(globals, /--ink:#202124/);
  assert.match(globals, /--action-green:#168447/);
  assert.match(designTokens, /--km-brand: #F36F21/);
  assert.match(designTokens, /--km-ink: #202124/);
  assert.match(designTokens, /--km-success: #168447/);
});

test("final search and carousel styling is flat, compact and contrast-safe", () => {
  assert.match(finalStyles, /search-bar\.kejetia-ai-search-bar\s*\{[\s\S]*?border-radius: 6px !important;[\s\S]*?background: #FFFFFF !important/);
  assert.match(finalStyles, /search-submit-icon\.kejetia-ai-submit[\s\S]*?background: var\(--storefront-orange\) !important;[\s\S]*?color: var\(--storefront-charcoal\) !important/);
  assert.match(finalStyles, /fresh-home-card\s*\{[\s\S]*?border-radius: 8px !important/);
  assert.match(home, /\[0, 1, 2\]\.map\(\(dotIndex\)/);
});

test("category panel and hero remain visible beneath the complete sticky header", () => {
  assert.match(finalStyles, /> header\.header\s*\{[\s\S]*?height: auto !important;[\s\S]*?overflow: visible !important/);
  assert.match(finalStyles, /kejetia-category-mega-menu\s*\{[\s\S]*?position: absolute !important;[\s\S]*?z-index: 1001 !important/);
  assert.match(finalStyles, /fresh-home-hero\s*\{[\s\S]*?margin: 16px 0 0 !important/);
});

test("product grid uses four desktop columns and two phone columns", () => {
  assert.match(finalStyles, /#products \.product-grid\s*\{[\s\S]*?grid-template-columns: repeat\(4, minmax\(0, 1fr\)\) !important/);
  assert.match(finalStyles, /@media \(max-width: 760px\)[\s\S]*?#products \.product-grid\s*\{[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important/);
  assert.match(home, /product-whatsapp-button/);
  assert.match(home, /product-call-button/);
  assert.match(home, /product-details-button/);
});

test("phone search, filter, carousel and contact actions retain 44px targets", () => {
  assert.match(finalStyles, /@media \(max-width: 760px\)[\s\S]*?search-tool-button, \.search-submit-icon, \.clear-search\)[\s\S]*?height: 44px !important/);
  assert.match(finalStyles, /fresh-home-pagination button\.is-active\s*\{ width: 44px !important; min-width: 44px !important; height: 44px !important; min-height: 44px !important; \}/);
  assert.match(finalStyles, /#products \.product-card \.product-card-actions > button\s*\{[\s\S]*?height: 44px !important;[\s\S]*?max-height: 44px !important/);
});
