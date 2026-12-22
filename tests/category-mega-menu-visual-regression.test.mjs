import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("final loaded stylesheet keeps category menu labels readable and bounds the panel", async () => {
  const css = await readFile(new URL("../src/app/kejetia-updates-20261220.css", import.meta.url), "utf8");
  const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

  assert.ok(layout.indexOf('import "./kejetia-updates-20261220.css"') > layout.indexOf('import "./premium-interface-polish.css"'), "repair stylesheet must load after earlier category styles");
  const repair = css.slice(css.lastIndexOf("/* Category mega-menu final cascade repair."));
  assert.ok(repair.length > 0, "final cascade repair must exist at the end of the last-loaded stylesheet");
  assert.ok(repair.includes("main.storefront-rebuild-v1 .trust-strip.kejetia-benefits-strip .kejetia-category-mega-menu"), "selector must match the category rail nested inside the header");
  assert.ok(!repair.includes("main.storefront-rebuild-v1 > section.trust-strip.kejetia-benefits-strip"), "avoid the incorrect direct-child selector");
  assert.ok(repair.includes("width: min(1120px, calc(100vw - 32px)) !important;"));
  assert.ok(repair.includes("color: #303944 !important;"));
  assert.ok(repair.includes("color: #c74300 !important;"));
  assert.ok(css.includes("font-size: 14px !important;"), "View all must use readable 14px text rather than the live 10px rule");
  assert.ok(css.includes("font-weight: 600 !important;"));
  assert.ok(repair.includes("gap: 16px 12px !important;"));
  assert.ok(repair.includes("height: min(620px, calc(100dvh - 132px)) !important;"));
  assert.ok(repair.includes("max-height: min(620px, calc(100dvh - 132px)) !important;"));
  assert.ok(repair.includes("grid-template-rows: minmax(0, 1fr) !important;"));
  assert.ok(repair.includes("overflow-y: auto !important;"));
  assert.ok(repair.includes("height: calc(100dvh - 112px) !important;"));
  assert.ok(repair.includes("grid-template-rows: minmax(0, min(38dvh, 280px)) minmax(0, 1fr) !important;"), "mobile menu must allocate separate bounded rows to the sidebar and content");
  assert.ok(repair.includes("@media (min-width: 761px) and (max-width: 1120px)"), "only compact desktop widths should collapse the Support label");
  assert.ok(home.includes('typeof candidate === "string" && candidate.length > 0 && !usedMegaMenuImageSources.has(candidate)'));
  assert.ok(home.includes('<span className="kejetia-category-option-label"><CategoryIcon size={16} aria-hidden="true" /> {categoryName(category.name)}</span>'));
  assert.ok(home.includes('<span className="kejetia-category-tile-label">{tile.label}</span>'));
});

test("category tile image candidates are deduplicated without passing undefined to Set.has", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/kejetia-updates-20261220.css", import.meta.url), "utf8");
  assert.ok(home.includes("const usedMegaMenuImageSources = new Set<string>();"));
  assert.ok(home.includes('.find((candidate): candidate is string => typeof candidate === "string" && candidate.length > 0 && !usedMegaMenuImageSources.has(candidate))'));
  assert.ok(home.includes("usedMegaMenuImageSources.add(image);"));
  assert.ok(home.includes('<span className="kejetia-category-tile-image-fallback" aria-hidden="true"><ShoppingBag size={22} /></span>'), "show a neutral icon rather than repeat a placeholder image when unique sources run out");
  const imageBuilder = home.slice(home.indexOf("const usedMegaMenuImageSources"), home.indexOf("const openMegaCategoryMenu"));
  assert.ok(!imageBuilder.includes('|| "/assets/product-image-placeholder.svg"'), "do not reuse the same placeholder after unique image sources are exhausted");
  assert.ok(css.includes(".kejetia-category-tile-image-fallback"), "style the non-image fallback consistently");
  assert.ok(home.includes("megaMenuTileLabels.map((label) => {"), "image deduplication should not leave an unused map index");
});
