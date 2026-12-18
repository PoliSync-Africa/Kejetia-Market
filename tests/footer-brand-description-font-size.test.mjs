import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const footerStyles = readFileSync(new URL("../src/app/mobile-storefront.css", import.meta.url), "utf8");

test("footer brand description targets the live Kejetia footer markup", () => {
  assert.match(home, /<section className="kejetia-footer-brand"/);
  assert.match(home, /<p>Discover quality finds from Ghanaian businesses and connect directly with vendors\.<\/p>/);
  assert.ok(layout.indexOf('import "./mobile-storefront.css";') > layout.indexOf('import "./storefront-body-redesign.css";'));
});

test("final-loaded storefront stylesheet keeps footer description compact on desktop and mobile", () => {
  assert.match(footerStyles, /html body main\.storefront-rebuild-v1:not\(#kejetia-legacy\):not\(#kejetia-body-legacy\) > footer\.kejetia-approved-footer \.kejetia-footer-brand > p \{\s*font-size: 13px !important;/s);
  assert.match(footerStyles, /@media \(max-width: 640px\) \{\s*html body main\.storefront-rebuild-v1:not\(#kejetia-legacy\):not\(#kejetia-body-legacy\) > footer\.kejetia-approved-footer \.kejetia-footer-brand > p \{\s*font-size: 12px !important;/s);
});
