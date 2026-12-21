import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const heroImages = readFileSync(new URL("../src/lib/hero-images.mjs", import.meta.url), "utf8");
const homePage = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("homepage hero builds width-descriptor candidates for the public image CDN", () => {
  assert.match(heroImages, /export function getResponsiveHeroImageSrcSet\(src\)/);
  assert.match(heroImages, /if \(!src\.startsWith\("https:\/\/images\.unsplash\.com\/"\)\) return undefined/);
  assert.match(heroImages, /return \[320, 480, 768, 1200, 1600\]\.map\(\(width\)/);
  assert.match(heroImages, /searchParams\.set\("w", String\(width\)\)/);
  assert.match(heroImages, /searchParams\.set\("h", String\(Math\.round\(width \* originalHeight \/ originalWidth\)\)\)/);
  assert.match(heroImages, /searchParams\.set\("q", "75"\)/);
  assert.match(heroImages, /searchParams\.set\("auto", "format"\)/);
});

test("homepage hero uses responsive sizing and reserves eager loading for the first slide", () => {
  assert.match(homePage, /srcSet=\{getResponsiveHeroImageSrcSet\(slide\.image\)\}/);
  assert.match(homePage, /sizes="\(max-width: 767px\) 100vw, 50vw"/);
  assert.match(homePage, /loading=\{slideIndex === 0 \? "eager" : "lazy"\}/);
  assert.match(homePage, /fetchPriority=\{slideIndex === 0 \? "high" : "auto"\}/);
});

test("local hero assets are not treated as remote CDN candidates", () => {
  assert.match(heroImages, /if \(!src\.startsWith\("https:\/\/images\.unsplash\.com\/"\)\) return undefined/);
  assert.match(homePage, /image: "\/assets\/product-image-placeholder\.svg"/);
});
