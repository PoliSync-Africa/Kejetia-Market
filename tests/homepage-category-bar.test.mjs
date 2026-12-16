import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage category bar renders visible category links and a complete Categories menu", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const css = read("../src/app/premium-interface-polish.css");
  const start = home.indexOf('<section className="trust-strip kejetia-benefits-strip"');
  const end = home.indexOf("</section>", start);
  const bar = home.slice(start, end);

  assert.ok(start >= 0 && end > start, "homepage category bar should exist");
  assert.match(bar, /categories\.slice\(0,\s*8\)\.map\(/, "bar should render up to eight category links");
  assert.match(bar, /<span>Categories<\/span>/, "overflow categories should be reachable through Categories");
  assert.doesNotMatch(bar, /<span>More<\/span>/, "the old More label should be removed");
  assert.doesNotMatch(bar, /Why choose Kejetia Online Mall\?|Discover Ghanaian businesses|Contact sellers directly/,
    "benefit copy must not replace category navigation");
  assert.match(css, /\.kejetia-category-links\s*\{[\s\S]*?display:\s*flex\s*!important;/,
    "category links should stay on one horizontal line");
  assert.match(css, /\.kejetia-category-links\s+button[\s\S]*?white-space:\s*nowrap/,
    "category labels should not wrap onto multiple lines");
  const finalStripFix = css.slice(css.lastIndexOf("Homepage category strip: one continuous, visible grey navigation row"));
  assert.match(finalStripFix, /height:\s*36px\s*!important;[\s\S]*?min-height:\s*36px\s*!important;/,
    "the final category strip override should keep a consistent 36px height");
  assert.match(finalStripFix, /button:nth-child\(n\+5\)[\s\S]*?display:\s*inline-flex\s*!important;/,
    "mobile overrides must keep later categories visible and scrollable");
  assert.match(finalStripFix, /overflow-x:\s*auto\s*!important;/,
    "mobile category links should scroll horizontally instead of being clipped");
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
