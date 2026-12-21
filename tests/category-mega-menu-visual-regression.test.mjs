import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("category mega-menu keeps labels readable and the panel bounded on desktop", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const repair = css.slice(css.lastIndexOf("/* Category mega-menu visual regression repair */"));

  assert.ok(repair.length > 0, "final category-menu repair must follow earlier conflicting overrides");
  assert.match(repair, /\.kejetia-category-mega-menu\s*\{[^}]*width:\s*min\(900px, calc\(100vw - 32px\)\) !important/);
  assert.match(repair, /\.kejetia-category-option-label\s*\{[^}]*color:\s*#303944 !important/);
  assert.match(repair, /\.kejetia-category-tile-label\s*\{[^}]*color:\s*#303944 !important/);
  assert.match(repair, /\.kejetia-category-view-all\s*\{[^}]*color:\s*#c74300 !important/);
  assert.match(repair, /\.kejetia-category-tile-grid\s*\{[^}]*gap:\s*16px 12px !important/);
  assert.match(repair, /@media \\(max-width: 1120px\\) and \\(min-width: 761px\\)[\\s\\S]*?width: min\\(900px, calc\\(100vw - 32px\\)\\) !important/);
  assert.match(repair, /@media \\(min-width: 761px\\) and \\(max-width: 1120px\\)[\\s\\S]*?header-support-action > span[\\s\\S]*?display: none !important/);
});

test("category tile imagery avoids repeating a product image within the same menu", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /const usedMegaMenuImageSources = new Set<string>\(\)/);
  assert.match(home, /!usedMegaMenuImageSources\.has\(candidate\)/);
  assert.match(home, /usedMegaMenuImageSources\.add\(image\)/);
});
