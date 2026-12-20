import test from "node:test";
import assert from "node:assert/strict";
import { getResponsiveHeroImageSrcSet } from "../src/lib/hero-images.mjs";

test("phone banners include a small 320px source instead of forcing the 1200px original", () => {
  const source = "https://images.unsplash.com/photo-example?w=1200&h=760&q=85";
  const candidates = getResponsiveHeroImageSrcSet(source).split(", ");
  assert.equal(candidates.length, 5);
  const first = new URL(candidates[0].replace(/ 320w$/, ""));
  assert.equal(first.searchParams.get("w"), "320");
  assert.equal(first.searchParams.get("h"), "203");
  assert.equal(first.searchParams.get("q"), "75");
  assert.equal(first.searchParams.get("auto"), "format");
});
test("desktop high density displays retain a 1600px source with the original crop", () => {
  const result = getResponsiveHeroImageSrcSet("https://images.unsplash.com/photo-example?w=1200&h=760");
  const last = new URL(result.split(", ").at(-1).replace(/ 1600w$/, ""));
  assert.equal(last.searchParams.get("w"), "1600");
  assert.equal(last.searchParams.get("h"), "1013");
});
test("local assets and other hosts are never rewritten", () => {
  for (const src of ["/assets/product-image-placeholder.svg", "https://example.com/photo", "https://images.unsplash.com.evil.test/photo"]) {
    assert.equal(getResponsiveHeroImageSrcSet(src), undefined);
  }
});
