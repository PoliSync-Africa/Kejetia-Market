import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage category bar has an orange Categories trigger, visible links and More at the end", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const css = read("../src/app/premium-interface-polish.css");
  const workspace = read("../src/components/WorkspaceMenuContent.tsx");
  const start = home.indexOf('<section id="categories" className="trust-strip kejetia-benefits-strip"');
  const end = home.indexOf("</section>\n      </header>", start);
  const bar = home.slice(start, end);

  assert.ok(start >= 0 && end > start, "homepage category bar should exist");
  assert.match(bar, /kejetia-category-main-trigger[\s\S]*?<span>Categories<\/span>/,
    "the orange Categories control should appear at the start of the bar");
  assert.match(bar, /categories\.slice\(0,\s*6\)\.map\(/,
    "a small set of individual categories should appear in the bar");
  assert.match(bar, /kejetia-category-more-trigger[\s\S]*?<span>More<\/span>/,
    "More should remain at the far end of the bar");
  assert.ok(bar.indexOf('className="kejetia-category-more-trigger"') > bar.indexOf('<nav className="kejetia-category-links"'),
    "More should appear after the individual category links");
  assert.match(bar, /categories\.map\(\(category\)/,
    "the dropdown should list all available categories");
  assert.match(home, /kejetia-category-main-wrap, \.kejetia-category-more-wrap, \.kejetia-category-mega-menu/,
    "both category controls and the menu should participate in hover opening");
  assert.match(css, /background(?:-color)?: #3d434a !important;/,
    "the bar should use a deep grey background");
  assert.match(css, /\.kejetia-category-main-trigger[\s\S]*?background: #ff5a00 !important;/,
    "the main Categories control should remain orange");
  assert.match(css, /\.kejetia-category-links > button[\s\S]*?flex: 1 1 0 !important;/,
    "desktop category links should distribute across the available width");
  assert.match(css.slice(css.lastIndexOf("Final category navigation")), /overflow-x: auto !important;/,
    "mobile category links should scroll horizontally");
  assert.match(workspace, /title: "Categories"[\s\S]*?Browse all categories[\s\S]*?href: "\/#categories"/,
    "workspace navigation should include a Categories entry that returns to the bar");
});

test("category bar keeps the More control and hover menu reachable at narrow widths", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const css = read("../src/app/premium-interface-polish.css");
  const finalRules = css.slice(css.lastIndexOf("Final category navigation"));

  assert.match(home, /onPointerEnter|pointerover/,
    "the storefront should support pointer-based dropdown interaction");
  assert.match(finalRules, /@media \(max-width: 760px\)/,
    "category bar needs a mobile layout rule");
  assert.match(finalRules, /\.kejetia-category-mega-menu[\s\S]*?width: calc\(100vw - 16px\) !important;/,
    "the category menu should fit within mobile viewport width");
  assert.match(finalRules, /\.kejetia-category-more-trigger[\s\S]*?white-space: nowrap !important;/,
    "More should remain on a single line");
});
