import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage keeps one existing carousel and adds five campaigns for 15 total slides", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const match = home.match(/const HOME_HERO_SLIDES = \[([\s\S]*?)\] as const;/);
  assert.ok(match, "existing homepage carousel data should remain in place");
  assert.equal((match[1].match(/eyebrow:/g) || []).length, 15);
  assert.match(match[1], /title: "Everything You Need, in One Mall"/);
  assert.match(match[1], /title: "Grow Your Business Online"/);
  assert.match(match[1], /title: "Discover Your Next Favourite"/);
  assert.match(match[1], /title: "Find More\. Compare More\."/);
  assert.match(match[1], /title: "Your Shop Deserves to Be Seen"/);
  assert.match(home, /className="fresh-home-hero"/);
});

test("premium carousel themes use charcoal, white and orange, not red backgrounds", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /\.fresh-home-card--charcoal\s*\{\s*background:\s*#262626/);
  assert.match(css, /\.fresh-home-card--white\s*\{\s*background:\s*#ffffff/);
  assert.match(css, /\.fresh-home-card--white \.fresh-home-card-copy > b\s*\{[\s\S]*?background:\s*#f36f21/);
  assert.match(css, /\.product-card\s*\{[\s\S]*?background:\s*#ffffff/);
  assert.match(css, /\.product-badge\.discount-percentage-badge\s*\{\s*background:\s*#c62828/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("demo catalogue contains exactly 10 curated labelled samples and preserves the safe fallback gate", async () => {
  const api = await readFile(new URL("../src/app/api/products/route.ts", import.meta.url), "utf8");
  assert.match(api, /Array\.from\(\{ length: 10 \}/);
  assert.match(api, /description: `Demo listing\. \$\{template\.details\} Not a real product for sale\.`/);
  assert.match(api, /seller: "Demo only"/);
  assert.match(api, /sellerStoreName: "Kejetia Demo Store"/);
  assert.match(api, /const canUseDemoCatalogue = !query && !category && !businessType && !brand/);
  assert.match(api, /if \(total === 0 && canUseDemoCatalogue\) return demoCatalogueResponse\(limit, offset\);/);
  assert.match(api, /const hasMore = nextOffset < DEMO_CATALOGUE_PRODUCTS.length/);
  assert.match(api, /length: 10/);
  assert.match(api, /nextOffset: hasMore \? nextOffset : null/);
});
