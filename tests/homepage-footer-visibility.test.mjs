import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage footer is always visible in normal document flow", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const footer = await readFile(new URL("../src/components/MarketplaceFooter.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(home, /<MarketplaceFooter\b/);
  assert.match(footer, /<footer id="help" className="footer footer-premium kejetia-approved-footer">/);
  assert.match(css, /html body main\.storefront-rebuild-v1 > footer\.kejetia-approved-footer\s*\{[\s\S]*?display: block !important;[\s\S]*?content-visibility: visible !important;[\s\S]*?opacity: 1 !important;[\s\S]*?visibility: visible !important;/);
  assert.match(css, /position: relative !important;[\s\S]*?overflow: visible !important;/);
});

test("homepage footer has responsive professional layout and accessible navigation", async () => {
  const footer = await readFile(new URL("../src/components/MarketplaceFooter.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(footer, /aria-label="Legal links"/);
  assert.match(footer, /aria-labelledby="kejetia-footer-customer"/);
  assert.match(css, /\.kejetia-approved-footer \.kejetia-footer-main\s*\{[\s\S]*?display: grid !important;[\s\S]*?grid-template-columns:/);
  assert.match(css, /@media \(max-width: 640px\)\s*\{[\s\S]*?\.kejetia-approved-footer \.kejetia-footer-main/);
  assert.match(css, /background: #F36F21 !important;[\s\S]*?color: #202124 !important;/);
});
