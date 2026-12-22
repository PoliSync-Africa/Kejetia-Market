import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("category rail action and mega-menu close control stay visible and usable", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /View all categories/);
  assert.match(home, /className="kejetia-category-close"[^>]*aria-label="Close categories"/);
  const repair = css.slice(css.lastIndexOf("Repair category controls:"));
  assert.match(repair, /\.category-rail-heading > button[\s\S]*?color:\s*#B94A0C\s*!important/);
  assert.match(repair, /\.kejetia-category-close[\s\S]*?flex:\s*0 0 32px\s*!important[\s\S]*?aspect-ratio:\s*1 \/ 1\s*!important/);
  assert.match(repair, /\.kejetia-category-close svg[\s\S]*?stroke:\s*#202833\s*!important/);
  assert.match(repair, /@media\s*\(max-width:\s*760px\)/);
});
