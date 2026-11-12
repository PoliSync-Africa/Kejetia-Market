import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const catalogueRoute = read("../src/app/api/products/route.ts");
const storefront = read("../src/app/HomePageClient.tsx");
const storefrontStyles = read("../src/app/pro-storefront.css");

test("public catalogue supports bounded deterministic pagination", () => {
  assert.match(catalogueRoute, /rawOffset = Number\(request\.nextUrl\.searchParams\.get\("offset"\)/);
  assert.match(catalogueRoute, /Math\.min\(10_000, Math\.floor\(rawOffset\)\)/);
  assert.match(catalogueRoute, /\.skip\(offset\)/);
  assert.match(catalogueRoute, /\.limit\(limit \+ 1\)/);
  assert.match(catalogueRoute, /const hasMore = pageItems\.length > limit/);
  assert.match(catalogueRoute, /pagination:\s*\{\s*offset, limit, hasMore, nextOffset:/);
  assert.match(catalogueRoute, /matchingPublicStoreIds/);
  assert.match(catalogueRoute, /profile\.publishStoreName === true/);
});

test("storefront searches against the API and can progressively load more catalogue pages", () => {
  assert.match(storefront, /function buildCatalogueQuery\(/);
  assert.match(storefront, /params\.set\("q", query\)/);
  assert.match(storefront, /refreshCatalogue\(buildCatalogueQuery\(search, activeCategory, activeBusinessType\)\)/);
  assert.match(storefront, /setCatalogueHasMore\(payload\.pagination\?\.hasMore === true\)/);
  assert.match(storefront, /async function loadMoreProducts\(\)/);
  assert.match(storefront, /params\.set\("offset", String\(catalogueOffset\)\)/);
  assert.match(storefront, /className="catalogue-pagination"/);
  assert.match(storefront, /Load more products/);
  assert.match(storefrontStyles, /\.catalogue-pagination/);
});

test("products without reviews are not shown with artificial zero-star scores", () => {
  assert.match(storefront, /rating-unrated/);
  assert.match(storefront, /No customer reviews yet/);
  assert.match(storefront, /New listing/);
  assert.doesNotMatch(storefront, /className="review-form"/);
  assert.doesNotMatch(storefront, /Reviews added here are a local preview/);
  assert.doesNotMatch(storefront, /reviewsByProduct/);
  assert.doesNotMatch(storefront, /cartTotal/);
  assert.match(storefront, /aria-label=\{\`Open cart: \$\{cartCount\} items\`\}/);
});
