import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage keeps the Categories menu and one category carousel without duplicate quick links", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const css = read("../src/app/premium-interface-polish.css");
  const christmasCss = read("../src/app/globals.css");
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

test("desktop category bar contains functional promotion shortcuts and the Christmas wishes banner sits below the category carousel", async () => {
  const home = await read("../src/app/HomePageClient.tsx");
  const css = await read("../src/app/globals.css");
  const christmasCss = css;
  const legacyCss = await read("../src/app/kejetia-updates-20261220.css");
  const category = home.indexOf('className="category-rail"');
  const wishes = home.indexOf('className="christmas-wishes-banner"');
  assert.ok(category >= 0 && wishes > category, "Christmas wishes should follow the category carousel");
  assert.match(home, /<h1 className="homepage-seo-heading">Buy, Sell &amp; Find Jobs in Ghana \| Kejetia Online Mall<\/h1>/, "the homepage H1 should match the SEO title and include marketplace and job-search intent");
  assert.doesNotMatch(home, /<h1 className="homepage-seo-heading">[\s\S]*?christmas-word-/, "seasonal wording must not replace the permanent homepage H1");
  assert.match(home, /className="christmas-wishes-banner"[\s\S]*?SEASON&apos;S GREETINGS/, "seasonal messaging remains in the festive announcement banner");
  assert.match(christmasCss, /@keyframes christmas-word-lights\s*\{/i, "headline light-cycle keyframes exist");
  for (const colour of ["#ff525e", "#8ff0b0", "#ffe08a"]) assert.ok(christmasCss.includes(colour), `headline light cycle includes ${colour}`);
  assert.match(css, /christmas-word-mall\{animation-delay:1\.2s/i, "the light sequence is staggered across the complete greeting");
  assert.match(christmasCss, /prefers-reduced-motion:reduce[^}]*christmas-word[^}]*animation:none!important/i, "headline light animation respects reduced-motion settings");
  assert.doesNotMatch(home, /className="kejetia-category-promo-title kj-christmas-promo-title"/);
  assert.match(css, /christmas-wishes-banner\{[^}]*background:linear-gradient\([^}]*#064b2d[^}]*#a51f2b/i, "Christmas banner uses a premium evergreen-to-ruby gradient");
  assert.match(css, /christmas-wishes-eyebrow\{[^}]*color:#ffe49a/i, "Christmas eyebrow uses an elegant gold accent");
  assert.match(css, /christmas-wishes-banner \.homepage-seo-heading\{[^}]*color:#fff/i, "Christmas headline has high-contrast white text");
  assert.match(css, /christmas-wishes-banner\{[^}]*animation:christmas-luxe-background/i, "the banner background is animated");
  assert.match(css, /@keyframes\s+christmas-sparkle-field/, "the banner includes a moving sparkle field");
  assert.match(css, /@keyframes\s+christmas-sheen/, "the banner includes a subtle animated light sweep");
  assert.match(home, /christmas-wishes-fish[\s\S]*?🐟/, "Christmas wishes banner includes the diving fish accent");
  assert.match(css, /@keyframes\s+christmas-fish-dive/, "fish should have a defined diving animation");
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*?\.christmas-wishes-santa[\s\S]*?animation:none/i,
    "decorative motion must respect reduced-motion preferences");

  assert.match(home, /setSpotlightCollection\("flash-sale"\)/);
  assert.match(home, /setSpotlightCollection\("best-deals"\)/);
  assert.match(home, /setSpotlightCollection\("top-rated"\)/);
  assert.match(home, /href="#featured-stores"/);
  assert.match(home, /href="\/jobs"[\s\S]*?Search Jobs/, "Search Jobs must be directly reachable from the grey category bar");
  assert.match(legacyCss, /@media\s*\(min-width:\s*761px\)[\s\S]*?\.campaign-deal-flash,[\s\S]*?\.campaign-deal-verified\s*\{\s*display:\s*none\s*!important/);
  assert.match(legacyCss, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.kejetia-category-promo-links\s*\{\s*display:\s*none/);
  assert.match(home, /className="kejetia-christmas-hat"/, "the official header logo wears a festive red-and-white Santa hat");
  assert.match(home, /christmas-wishes-balloons[\s\S]*?balloon-fourteen/, "the Christmas banner includes a field of floating balloons");
  assert.match(christmasCss, /linear-gradient\(128deg,#176b3b 0%,#10552f 48%,#0b4429 100%\)/, "the banner uses a mid-dark evergreen background");
  assert.match(christmasCss, /@keyframes christmas-balloon-rise/, "balloons have a floating rise animation");
  assert.match(christmasCss, /@keyframes christmas-balloon-lights/, "balloons pulse with changing festive lights");
  assert.match(christmasCss, /prefers-reduced-motion:reduce[^}]*christmas-balloon[^}]*animation:none!important/i, "balloon animation respects reduced-motion settings");

});


test("Christmas headline cycles slowly through seven crisp colours", () => {
  const css = read("../src/app/globals.css");
  assert.match(css, /christmas-word-lights-premium 14s linear infinite/);
  assert.match(css, /@keyframes christmas-word-lights-premium/);
  for (const colour of ["#ffd6d9", "#ffe8a3", "#c5ffd8", "#c3e3ff", "#f0ddff", "#ffe0c9", "#fff"]) {
    assert.ok(css.includes(colour), `premium Christmas headline cycle includes ${colour}`);
  }
  assert.match(css, /prefers-reduced-motion:reduce[^}]*christmas-word[^}]*animation:none!important/i);
});

test("premium Christmas headline override also disables animation for reduced-motion users", () => {
  const css = read("../src/app/globals.css");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.christmas-wishes-banner \.homepage-seo-heading \.christmas-word \{[\s\S]*?animation: none !important/);
});
