import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const footerStyles = readFileSync(new URL("../src/app/storefront-body-redesign.css", import.meta.url), "utf8");

test("footer brand description targets the live Kejetia footer markup", () => {
  assert.match(home, /<section className="kejetia-footer-brand"/);
  assert.match(home, /<p>Discover quality finds from Ghanaian businesses and connect directly with vendors\.<\/p>/);
  assert.match(layout, /import "\.\/storefront-body-redesign\.css";/);
});

test("footer brand description uses a compact size after higher-specificity footer rules", () => {
  assert.match(footerStyles, /\.kejetia-footer-brand\s*>\s*p[^{}]*\{[^}]*font-size:\s*13px\s*!important/s);
  assert.match(footerStyles, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.kejetia-footer-brand\s*>\s*p[^{}]*\{[^}]*font-size:\s*12px\s*!important/s);
});
