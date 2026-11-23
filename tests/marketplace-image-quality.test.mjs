import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/components/MarketplaceImage.tsx", import.meta.url), "utf8");

test("Unsplash catalogue and cart images retain quality 75", () => {
  assert.match(source, /imageUrl\.hostname !== "images\.unsplash\.com"/);
  assert.match(source, /imageUrl\.searchParams\.set\("q",\s*"75"\)/);
  assert.doesNotMatch(source, /imageUrl\.searchParams\.set\("q",\s*"65"\)/);
});
