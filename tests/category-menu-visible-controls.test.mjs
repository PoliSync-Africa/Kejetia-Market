import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("category rail action and mega-menu close control stay visible and usable", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.ok(home.includes("View all categories"));
  assert.ok(home.includes('className="kejetia-category-close"'));
  assert.ok(home.includes('aria-label="Close categories"'));
  const repair = css.slice(css.lastIndexOf("Repair category controls:"));
  assert.ok(repair.includes(".category-rail-heading > button"));
  assert.ok(repair.includes("color: #B94A0C !important"));
  assert.ok(repair.includes("flex: 0 0 32px !important"));
  assert.ok(repair.includes("aspect-ratio: 1 / 1 !important"));
  assert.ok(repair.includes("stroke: #202833 !important"));
  assert.ok(repair.includes("@media (max-width: 760px)"));
});
