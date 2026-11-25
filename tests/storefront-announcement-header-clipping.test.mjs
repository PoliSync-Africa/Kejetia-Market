import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("storefront announcement header does not translate text outside its viewport", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const fix = css.slice(css.lastIndexOf("Final header clipping fix"));
  assert.match(fix, /html body :is\(header, main\.storefront-rebuild-v1\) \.market-announcement-carousel[\s\S]*?height: 80px !important;/);
  assert.doesNotMatch(fix, /html body main\.storefront-rebuild-v1 \.market-announcement/);
  assert.match(fix, /html body :is\(header, main\.storefront-rebuild-v1\) \.market-announcement-service-track[\s\S]*?animation: none !important;[\s\S]*?transform: none !important/);
  assert.match(fix, /market-announcement-marquee-track\s*\{[\s\S]*?grid-template-columns: repeat\(4, minmax\(0, 1fr\)\) !important;[\s\S]*?animation: none !important;[\s\S]*?transform: none !important/);
  assert.match(fix, /market-announcement-promo:nth-child\(n\+5\)\s*\{\s*display: none !important;/);
  assert.match(fix, /market-announcement-service-track\s*\{[\s\S]*?flex-direction: row !important;[\s\S]*?animation: none !important;[\s\S]*?transform: none !important/);
  assert.match(fix, /market-announcement-service-item:nth-child\(n\+5\)\s*\{\s*display: none !important;/);
  assert.match(fix, /@media \(max-width: 1000px\)/);
  assert.match(fix, /@media \(max-width: 600px\)/);
});
