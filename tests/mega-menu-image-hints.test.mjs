import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("mega-menu image hints use valid URLs and local fallbacks", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const start = home.indexOf("const MEGA_MENU_IMAGE_HINTS");
  const end = home.indexOf("\n];", start);
  assert.notEqual(start, -1, "mega-menu image hints should be defined");
  assert.notEqual(end, -1, "mega-menu image hints should have a clear end");
  const hints = home.slice(start, end);
  assert.doesNotMatch(hints, /https:\/\/\/assets\//, "fallback URLs must not contain an invalid host");
  assert.doesNotMatch(hints, /product-image-placeholder\.svg-[a-z0-9]+\?/, "fallback paths must not include corrupted Unsplash suffixes");
  assert.match(hints, /src: "\/assets\/product-image-placeholder\.svg"/);
  for (const match of hints.matchAll(/src:\s*"([^"]+)"/g)) {
    const src = match[1];
    assert.ok(src.startsWith("/") || /^https:\/\//.test(src), "image hint should be a local path or absolute HTTPS URL: " + src);
  }
});
