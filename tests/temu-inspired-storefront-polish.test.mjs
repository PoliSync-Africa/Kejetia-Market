import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("storefront polish keeps the homepage image-led, sharp, and reduced-motion friendly", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const homepage = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(css, /Temu-inspired storefront refinement/);
  assert.match(homepage, /className="fresh-home-hero"/);
  assert.match(homepage, /className="category-rail-track"/);
  assert.match(homepage, /\[0, 1, 2\]\.map\(\(dotIndex\)/, "the hero must retain exactly three carousel indicators");
  assert.match(css, /\.fresh-home-card-image\s*\{[\s\S]*?filter:\s*none\s*!important/);
  assert.match(css, /\.fresh-home-pagination button\s*\{[\s\S]*?border-radius:\s*50%\s*!important/);
  assert.match(css, /\.category-rail-track\s*\{[\s\S]*?scroll-snap-type:\s*x mandatory\s*!important/);
  assert.match(css, /\.category-rail-card:hover,[\s\S]*?\.category-rail-card\.active\s*\{[\s\S]*?border-color:\s*#F36F21/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.fresh-home-card-image[\s\S]*?transition:\s*none\s*!important/);
});
