import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("storefront stability overrides load after legacy styles", async () => {
  const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  const cssImport = layout.indexOf('import "./storefront-stability-fixes.css";');
  assert.notEqual(cssImport, -1, "the stability override stylesheet must be imported");
  for (const legacyStyle of [
    'import "./globals.css";',
    'import "./premium-interface-polish.css";',
    'import "./premium-auth-square-header.css";',
  ]) {
    const index = layout.indexOf(legacyStyle);
    if (index !== -1) assert.ok(cssImport > index, "stability CSS must follow " + legacyStyle);
  }
});

test("header utility controls cannot be clipped by a fixed-height or nowrap header", async () => {
  const css = await readFile(new URL("../src/app/storefront-stability-fixes.css", import.meta.url), "utf8");
  assert.match(css, /main\.storefront-rebuild-v1 \{[\s\S]*?height: auto !important[\s\S]*?overflow-y: visible !important/);
  assert.match(css, /\.header-main\.container \{[\s\S]*?flex-wrap: nowrap !important[\s\S]*?overflow: visible !important/);
  assert.match(css, /\.header-main > \.header-actions \{[\s\S]*?overflow: visible !important/);
  assert.match(css, /@media \(min-width: 761px\) and \(max-width: 1400px\)[\s\S]*?flex-wrap: wrap !important/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: repeat\(auto-fit, minmax\(40px, 1fr\)\) !important/);
});

test("homepage footer remains visible in normal document flow on every viewport", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const footer = await readFile(new URL("../src/components/MarketplaceFooter.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/storefront-stability-fixes.css", import.meta.url), "utf8");
  assert.match(home, /<MarketplaceFooter\b/);
  assert.match(footer, /<footer id="help" className="footer footer-premium kejetia-approved-footer">/);
  assert.match(css, /footer\.kejetia-approved-footer \{[\s\S]*?display: block !important[\s\S]*?visibility: visible !important[\s\S]*?content-visibility: visible !important/);
  assert.match(css, /footer\.kejetia-approved-footer \.kejetia-footer-main \{[\s\S]*?display: grid !important[\s\S]*?overflow: visible !important/);
});
