import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("every shopping category has its own curated product photograph", async () => {
  const products = await read("../src/data/products.ts");
  const photography = await read("../src/data/category-photography.ts");
  const categoryBlock = products.match(/export const categories = \[([\s\S]*?)\n\];/)?.[1];
  assert.ok(categoryBlock, "shopping categories remain discoverable in the product catalogue");
  const categoryNames = [...categoryBlock.matchAll(/name: "([^"]+)"/g)].map((match) => match[1]);
  const photoNames = [...photography.matchAll(/^  "([^"]+)": \{ src:/gm)].map((match) => match[1]);
  assert.equal(categoryNames.length, 18, "all current shopping categories are covered");
  assert.equal(new Set(photoNames).size, photoNames.length, "photo mapping keys are unique");
  assert.deepEqual([...photoNames].sort(), [...categoryNames].sort(), "photo mapping exactly matches catalogue categories");
  assert.doesNotMatch(photography, /product-image-placeholder\.svg|placehold\.co|picsum\.photos/i, "category artwork must not use generic placeholders");
});

test("desktop and mobile category rails render category photography and keep their selection handlers", async () => {
  const homepage = await read("../src/app/HomePageClient.tsx");
  const mobileRail = await read("../src/components/mobile/MobileCategoryRail.tsx");
  assert.match(homepage, /import \{ categoryPhotography \} from "@\/data\/category-photography"/);
  assert.match(homepage, /className="category-rail-photo"><MarketplaceImage src=\{categoryPhotography\[category\.name\]\.src\}/);
  assert.match(homepage, /image: categoryPhotography\[category\.name\]\.src/);
  assert.match(mobileRail, /kj-mobile-category-image/);
  assert.match(mobileRail, /onClick=\{\(\) => onSelect\(name\)\}/);
  assert.match(homepage, /refreshCatalogueWithFilters\(\{\}, search, nextCategory, activeBusinessType\)/);
});

test("category photo tiles use consistent crops and the approved brand orange", async () => {
  const css = await read("../src/app/premium-interface-polish.css");
  assert.match(css, /category-rail-photo img[\s\S]*?object-fit: cover/);
  assert.match(css, /kj-mobile-category-image img[\s\S]*?object-fit: cover/);
  assert.match(css, /border-radius: 4px/);
  assert.match(css, /#F36F21/);
});
