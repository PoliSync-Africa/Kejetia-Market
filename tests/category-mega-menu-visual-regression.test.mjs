import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("final loaded stylesheet keeps category menu labels readable and bounds the panel", async () => {
  const css = await readFile(new URL("../src/app/kejetia-updates-20261220.css", import.meta.url), "utf8");
  const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

  assert.ok(layout.indexOf('import "./kejetia-updates-20261220.css"') > layout.indexOf('import "./premium-interface-polish.css"'), "repair stylesheet must load after the earlier category styles");
  const repair = css.slice(css.lastIndexOf("/* Category mega-menu final cascade repair."));
  assert.ok(repair.length > 0, "final cascade repair must exist at the end of the last-loaded stylesheet");
  assert.ok(repair.includes("main.storefront-rebuild-v1 .trust-strip.kejetia-benefits-strip .kejetia-category-mega-menu"), "selector must match the category rail nested inside the header, not assume it is a direct child of main");
  assert.ok(!repair.includes("main.storefront-rebuild-v1 > section.trust-strip.kejetia-benefits-strip"), "do not use a direct-child selector that misses the nested category rail");
  assert.match(repair, /\.kejetia-category-mega-menu\s*\{[^}]*width:\s*min\(1120px, calc\(100vw - 32px\)\) !important/);
  assert.match(repair, /\.kejetia-category-option-label[\s\S]*?color: #303944 !important/);
  assert.match(repair, /\.kejetia-category-tile-label\s*\{[^}]*color: #303944 !important/);
  assert.match(repair, /\.kejetia-category-view-all\s*\{[^}]*color: #c74300 !important/);
  assert.match(repair, /\.kejetia-category-tile-grid\s*\{[^}]*gap: 16px 12px !important/);
  assert.match(repair, /height: min\(620px, calc\(100dvh - 132px\)\) !important/);
  assert.match(repair, /max-height: min\(620px, calc\(100dvh - 132px\)\) !important/);
  assert.match(repair, /grid-template-rows: minmax\(0, 1fr\) !important/);
  assert.match(repair, /overflow-y: auto !important/);
  assert.match(repair, /height: calc\(100dvh - 112px\) !important/);
  assert.match(repair, /header-support-action > span[\s\S]*?display: none !important/);
  assert.match(home, /typeof candidate === "string" && candidate\.length > 0 && !usedMegaMenuImageSources\.has\(candidate\)/);
  assert.match(home, /<span className="kejetia-category-option-label"><CategoryIcon size=\{16\} aria-hidden="true" \/> \{categoryName\(category\.name\)\}<\/span>/);
  assert.match(home, /<span className="kejetia-category-tile-label">\{tile\.label\}<\/span>/);
});

test("category tile image candidates are deduplicated without passing undefined to Set.has", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /const usedMegaMenuImageSources = new Set<string>\(\)/);
  assert.match(home, /\.find\(\(candidate\): candidate is string => typeof candidate === "string" && candidate\.length > 0 && !usedMegaMenuImageSources\.has\(candidate\)\)/);
  assert.match(home, /usedMegaMenuImageSources\.add\(image\)/);
});
