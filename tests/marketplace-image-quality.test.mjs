import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/components/MarketplaceImage.tsx", import.meta.url), "utf8");

test("Unsplash catalogue and cart images retain quality 90", () => {
  assert.match(source, /imageUrl\.hostname !== "images\.unsplash\.com"/);
  assert.match(source, /imageUrl\.searchParams\.set\("q",\s*"90"\)/);
  assert.doesNotMatch(source, /imageUrl\.searchParams\.set\("q",\s*"65"\)/);
});


test("source CDN images supply density candidates while other vendor hosts remain direct", () => {
  assert.match(source, /new URL\(imageSrc\)\.hostname === "images\.unsplash\.com"/);
  assert.match(source, /\[320, 480, 768, 1200, 1600, 2000\]/);
  assert.match(source, /srcSet=\{srcSet\}/);
  assert.match(source, /sizes=\{sizes\}/);
  assert.match(source, /decoding=\{props\.decoding \?\? "async"\}/);
});
