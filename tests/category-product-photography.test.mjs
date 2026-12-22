import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { MARKETPLACE_CATEGORY_NAMES, marketplaceCategoryAliases, normalizeMarketplaceCategory } from "../src/lib/category-taxonomy.mjs";
import { LISTING_CATEGORIES } from "../src/lib/kejetia-assist-rules.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the shared taxonomy and photography map cover all 22 categories", async () => {
  const products = await read("../src/data/products.ts");
  const photography = await read("../src/data/category-photography.ts");
  const namesInProducts = products.match(/MARKETPLACE_CATEGORY_NAMES\\.map\\(\\(name\\)/);
  const photoNames = [...photography.matchAll(/^  "([^"]+)": \\{ src:/gm)].map((match) => match[1]);
  assert.ok(namesInProducts, "storefront categories are derived from the shared taxonomy");
  assert.equal(MARKETPLACE_CATEGORY_NAMES.length, 22);
  assert.deepEqual(LISTING_CATEGORIES, MARKETPLACE_CATEGORY_NAMES, "AI/vendor listing validation uses the storefront taxonomy");
  assert.equal(new Set(photoNames).size, photoNames.length, "photo mapping keys are unique");
  assert.deepEqual([...photoNames].sort(), [...MARKETPLACE_CATEGORY_NAMES].sort(), "photo mapping exactly matches canonical categories");
  assert.match(photography, /getCategoryPhotography/);
  assert.doesNotMatch(photography, /product-image-placeholder\\.svg|placehold\\.co|picsum\\.photos/i, "category artwork must not use generic placeholders");
});

test("older category labels resolve safely without inventing a wrong category", () => {
  assert.equal(normalizeMarketplaceCategory("Phones & Tablets"), "Phones & tablets");
  assert.equal(normalizeMarketplaceCategory("Electronics"), "Electronics");
  assert.equal(normalizeMarketplaceCategory("Toys & Games"), "Toys & games");
  assert.equal(normalizeMarketplaceCategory("Tools & Hardware"), "Tools & hardware");
  assert.equal(normalizeMarketplaceCategory("Other"), "Other");
  assert.equal(normalizeMarketplaceCategory("Jewellery & Accessories"), "Jewelry & watches");
  assert.ok(marketplaceCategoryAliases("Jewelry & watches").includes("Jewellery & Accessories"));
  assert.ok(!marketplaceCategoryAliases("Fashion").includes("Jewellery & Accessories"));
  assert.ok(!normalizeMarketplaceCategory("Electronics").includes("Phones"));
  assert.equal(normalizeMarketplaceCategory("Home and living"), "Home & living");
  assert.equal(normalizeMarketplaceCategory("not a real category"), "");
});

test("baby and kids uses baby product photography rather than a child lifestyle photo", async () => {
  const photography = await read("../src/data/category-photography.ts");
  assert.ok(
    photography.includes('"Baby & kids": { src: "https://images.unsplash.com/photo-1769010759023-430f18b0cb86"'),
    "Baby & kids should use the intended baby-product image URL",
  );
  assert.ok(
    photography.includes('alt: "Baby shoes and toy product photography"'),
    "Baby & kids image alt text should describe the product photo",
  );
});

test("desktop and mobile category rails share the photo resolver and selection handlers", async () => {
  const homepage = await read("../src/app/HomePageClient.tsx");
  const mobileRail = await read("../src/components/mobile/MobileCategoryRail.tsx");
  assert.match(homepage, /import \\{ getCategoryPhotography \\} from "@\\/data\\/category-photography"/);
  assert.match(homepage, /className="category-rail-photo"><MarketplaceImage src=\\{getCategoryPhotography\\(category\\.name\\)\\.src/);
  assert.match(homepage, /image: getCategoryPhotography\\(category\\.name\\)\\.src/);
  assert.match(mobileRail, /kj-mobile-category-image/);
  assert.match(mobileRail, /onClick=\\{\\(\\) => onSelect\\(name\\)\\}/);
  assert.match(homepage, /refreshCatalogueWithFilters\\(\\{\\}, search, nextCategory, activeBusinessType\\)/);
});

test("category photo tiles use consistent crops and the approved brand orange", async () => {
  const css = await read("../src/app/premium-interface-polish.css");
  assert.match(css, /category-rail-photo img[\\s\\S]*?object-fit: cover/);
  assert.match(css, /kj-mobile-category-image img[\\s\\S]*?object-fit: cover/);
  assert.match(css, /border-radius: 4px/);
  assert.match(css, /#F36F21/);
});

test("vendor product create/update and public category filters share the taxonomy", async () => {
  const createRoute = await read("../src/app/api/seller/products/route.ts");
  const updateRoute = await read("../src/app/api/seller/products/[id]/route.ts");
  const vendorForm = await read("../src/app/seller/page.tsx");
  const publicRoute = await read("../src/app/api/products/route.ts");
  assert.match(vendorForm, /MARKETPLACE_CATEGORY_NAMES\\.map\\(\\(category\\)/, "vendor form uses the shared category choices");
  assert.match(createRoute, /normalizeMarketplaceCategory\\(body\\?\\.category\\)/);
  assert.match(updateRoute, /normalizeMarketplaceCategory\\(body\\.category\\)/);
  assert.match(publicRoute, /normalizeMarketplaceCategory\\(requestedCategory\\)/);
  assert.match(publicRoute, /marketplaceCategoryAliases\\(category\\)/);
});
