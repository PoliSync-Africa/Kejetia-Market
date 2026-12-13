import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const homePage = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("homepage hero builds width-descriptor candidates for the public image CDN", () => {
  assert.match(homePage, /function getResponsiveHeroImageSrcSet\(src: string\): string \| undefined/);
  assert.match(homePage, /if \(!src\.startsWith\("https:\/\/images\.unsplash\.com\/"\)\) return undefined/);
  assert.match(homePage, /return \[480, 768, 1200\]\.map\(\(width\)/);
  assert.match(homePage, /searchParams\.set\("w", String\(width\)\)/);
  assert.match(homePage, /searchParams\.set\("h", String\(Math\.round\(width \* originalHeight \/ originalWidth\)\)\)/);
  assert.match(homePage, /searchParams\.set\("q", "75"\)/);
  assert.match(homePage, /searchParams\.set\("auto", "format"\)/);
});

test("homepage hero lets the browser choose a responsive source and lazy-loads later slides", () => {
  assert.match(homePage, /srcSet=\{getResponsiveHeroImageSrcSet\(slide\.image\)\}/);
  assert.match(homePage, /sizes="50vw"/);
  assert.match(homePage, /loading=\{slideIndex < 2 \? "eager" : "lazy"\}/);
  assert.match(homePage, /fetchPriority=\{slideIndex < 2 \? "high" : "auto"\}/);
});

test("local hero assets are not treated as remote CDN candidates", () => {
  assert.match(homePage, /if \(!src\.startsWith\("https:\/\/images\.unsplash\.com\/"\)\) return undefined/);
  assert.match(homePage, /image: "\/assets\/product-image-placeholder\.svg"/);
});
