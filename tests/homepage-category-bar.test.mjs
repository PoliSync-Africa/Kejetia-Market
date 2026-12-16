import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage category bar has an orange Categories trigger, visible links and More at the end", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const css = read("../src/app/premium-interface-polish.css");
  const start = home.indexOf('<section className="trust-strip kejetia-benefits-strip"');
  const end = home.indexOf("</section>\\n      </header>", start);
  const bar = home.slice(start, end);

  assert.ok(start >= 0 && end > start, "homepage category bar should exist");
  assert.match(bar, /kejetia-category-main-trigger[\\s\\S]*?<span>Categories<\\/span>/,
    "the orange Categories control should appear at the start of the bar");
  assert.match(bar, /categories\\.slice\\(0,\\s*6\\)\\.map\\(/, "a small set of individual categories should appear in the bar");
  assert.match(bar, /kejetia-category-more-trigger[\\s\\S]*?<span>More<\\/span>/,
    "More should remain at the far end of the bar");
  assert.match(bar, /id="kejetia-category-mega-menu"/, "Categories should reveal the full category menu");
  assert.match(home, /kejetia-category-main-wrap, \.kejetia-category-more-wrap, \.kejetia-category-mega-menu/,
    "both category controls and the menu should participate in hover opening");
  assert.match(css, /background(?:-color)?: #3d434a !important;/, "the bar should use a deep grey background");
  assert.match(css, /\.kejetia-category-main-trigger[\\s\\S]*?background: #ff5a00 !important;/,
    "the main Categories control should remain orange");
  assert.match(css, /\.kejetia-category-links > button[\\s\\S]*?flex: 1 1 0 !important;/,
    "desktop category links should distribute across the available width");
});

test("category bar remains in normal flow and is responsive", () => {
  const css = read("../src/app/premium-interface-polish.css");
  const categoryFix = css.slice(css.lastIndexOf("Homepage category bar visibility fix"));
  assert.match(categoryFix, /margin-bottom:\s*0\s*!important;/,
    "category bar must not be pulled behind the carousel");
  assert.match(categoryFix, /@media\s*\(max-width:\s*760px\)/,
    "category bar needs a mobile layout rule");
  assert.match(categoryFix, /\.kejetia-category-links[^}]*overflow:\s*hidden/,
    "category list should clip gracefully instead of breaking the header");
});
