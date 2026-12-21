import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("homepage fallback promotion images expose responsive CDN candidates", () => {
  const start = source.indexOf("const womanSlide = slotIndex % 2 === 0;");
  assert.notEqual(start, -1, "fallback promotion image block should exist");
  const end = source.indexOf('<span className="campaign-image-shade" />', start);
  assert.notEqual(end, -1, "fallback promotion image block should have its image overlay");
  const promotionImageBlock = source.slice(start, end);

  assert.match(
    promotionImageBlock,
    /srcSet=\{getResponsiveHeroImageSrcSet\(/,
    "promotion images should offer responsive Unsplash image candidates instead of only a 1200px source"
  );
  assert.match(
    promotionImageBlock,
    /sizes="\(max-width: 760px\) 100vw, 50vw"/,
    "responsive image candidates must use the rendered promotion tile size"
  );
});
