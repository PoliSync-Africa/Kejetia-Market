import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage keeps the Categories menu and one category carousel without duplicate quick links", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const css = read("../src/app/premium-interface-polish.css");
  const start = home.indexOf('<section className="trust-strip kejetia-benefits-strip"');
  const end = home.indexOf("</section>", start);
  const bar = home.slice(start, end);

  assert.ok(start >= 0 && end > start, "homepage category bar should exist");
  assert.doesNotMatch(bar, /className="kejetia-category-links"/, "the carousel must be the only desktop category list");
  assert.match(bar, /<span>Categories<\/span>/, "all categories should remain reachable through Categories");
  assert.match(home, /<section className="category-rail" aria-label="Shop by category">/);
  assert.doesNotMatch(bar, /<span>More<\/span>/, "the old More label should be removed");
  assert.doesNotMatch(bar, /Why choose Kejetia Online Mall\?|Discover Ghanaian businesses|Contact sellers directly/,
    "benefit copy must not replace category navigation");
  const finalStripFix = css.slice(css.lastIndexOf("Homepage category strip: one continuous, visible grey navigation row"));
  assert.match(finalStripFix, /height:\s*36px\s*!important;[\s\S]*?min-height:\s*36px\s*!important;/,
    "the final category strip override should keep a consistent 36px height");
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

test("desktop category bar contains functional promotion shortcuts and hides the duplicate tile row", async () => {
  const home = await read("../src/app/HomePageClient.tsx");
  const css = await read("../src/app/kejetia-updates-20261220.css");
  assert.match(home, /christmas-wishes-banner[\s\S]*?Merry Christmas from Kejetia Online Mall/);
  assert.doesNotMatch(home, /className="kejetia-category-promo-title kj-christmas-promo-title"/);
  assert.match(css, /\.kj-christmas-promo-title[\s\S]*?animation:\s*k(?:ejetia)?-christmas-glint/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.kj-christmas-promo-title/);
  assert.match(css, /christmas-wishes-banner[^}]*background:#fff/i, "Christmas wishes banner uses a clean white background");
  assert.match(css, /christmas-wishes-eyebrow[^}]*color:#b51f32/i, "Christmas wishes banner uses a festive red accent");
  assert.match(css, /christmas-wishes-banner \.homepage-seo-heading\{[^}]*color:#17623c/i, "Christmas headline uses evergreen green on white");
  assert.match(css, /prefers-reduced-motion:\s*no-preference/, "decorative motion should only run when motion is allowed");
  assert.match(home, /christmas-wishes-fish[\s\S]*?🐟/, "Christmas wishes banner includes the diving fish accent");
  assert.match(css, /@keyframes\s+kejetia-fish-dive/, "fish should have a defined diving animation");
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*?\.kj-christmas-promo-title::after[\s\S]*?animation:\s*none/i,
    "fish animation must respect reduced-motion preferences");

  assert.match(home, /setSpotlightCollection\("flash-sale"\)/);
  assert.match(home, /setSpotlightCollection\("best-deals"\)/);
  assert.match(home, /setSpotlightCollection\("top-rated"\)/);
  assert.match(home, /href="#featured-stores"/);
  assert.match(home, /href="\/jobs"[\s\S]*?Jobs &amp; Careers/, "Search Jobs must be directly reachable from the grey category bar");
  assert.match(css, /@media\s*\(min-width:\s*761px\)[\s\S]*?\.campaign-deal-flash,[\s\S]*?\.campaign-deal-verified\s*\{\s*display:\s*none\s*!important/);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.kejetia-category-promo-links\s*\{\s*display:\s*none/);
});
