import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getResponsiveHeroImageUrl } from "../src/lib/hero-images.mjs";

const source = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("responsive Unsplash image URL preserves crop ratio and requests a smaller candidate", () => {
  const src = "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&h=675&q=80";
  const candidate = new URL(getResponsiveHeroImageUrl(src, 480));

  assert.equal(candidate.hostname, "images.unsplash.com");
  assert.equal(candidate.searchParams.get("w"), "480");
  assert.equal(candidate.searchParams.get("h"), "270");
  assert.equal(candidate.searchParams.get("q"), "75");
  assert.equal(candidate.searchParams.get("auto"), "format");
  assert.equal(candidate.searchParams.get("fit"), "crop");
});

test("responsive image helper leaves non-Unsplash URLs unchanged", () => {
  const src = "https://example.com/promo.jpg?w=1200";
  assert.equal(getResponsiveHeroImageUrl(src, 480), src);
});

test("homepage promotion tiles use a responsive image loader and accurate rendered sizes", () => {
  const start = source.indexOf("const promotionImage = womanSlide");
  assert.notEqual(start, -1, "fallback promotion image block should exist");
  const end = source.indexOf('<span className="campaign-image-shade" />', start);
  assert.notEqual(end, -1, "fallback promotion image block should have its image overlay");
  const promotionImageBlock = source.slice(start, end);

  assert.match(
    promotionImageBlock,
    /loader=\{\(\{ src, width \}\) => getResponsiveHeroImageUrl\(src, width\)\}/,
    "promotion tiles should use Next Image's loader to generate responsive CDN candidates"
  );
  assert.match(
    promotionImageBlock,
    /sizes="\(max-width: 760px\) 100vw, 50vw"/,
    "responsive image candidates must use the rendered promotion tile size"
  );
});
