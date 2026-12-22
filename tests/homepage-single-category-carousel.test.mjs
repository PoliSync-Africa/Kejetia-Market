import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

test("homepage keeps one Shop by Category carousel instead of duplicate category grids and arrow rails", () => {
  assert.doesNotMatch(home, /storefront-reference-category-grid/);
  assert.match(home, /className="category-rail"/);
  assert.match(home, /Shop by Category/);
  assert.match(home, /className="category-rail-track"/);
  assert.doesNotMatch(home, /className="category-rail-arrow"/);
  assert.match(home, /onPointerDown=\{\(event\) =>/);
  assert.match(home, /onPointerMove=\{\(event\) =>/);
  assert.match(home, /setPointerCapture\(event\.pointerId\)/);
  assert.match(home, /onTouchStart=\{\(\) => setCategoryRailPaused\(true\)\}/);
  assert.match(styles, /\.storefront-rebuild-v1 > \.category-rail \{[\s\S]*?display: block !important/);
});

test("desktop category carousel frames product photos as circles without changing mobile frames", () => {
  assert.match(styles, /@media \\(min-width: 761px\\)[\\s\\S]*?\.category-rail \.category-rail-photo[\\s\\S]*?border-radius: 50% !important/);
  assert.match(styles, /\.category-rail-card:hover \.category-rail-photo[\\s\\S]*?border-color: #F36F21 !important/);
  assert.match(styles, /@media \\(max-width: 760px\\)/);
});
