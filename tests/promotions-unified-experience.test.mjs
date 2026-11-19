import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("video ads rotate after playback rather than being cut off at 15 seconds", async () => {
  const source = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(source, /onEnded=\{event=>\{if\(videoAds\.length>1\)\{setVideoAdIndex/);
  assert.doesNotMatch(source, /currentTime>=15/);
  assert.match(source, /autoPlay muted playsInline preload="auto" controls/);
  assert.match(source, /campaign-ad-tag">Sponsored<\/span>/);
});

test("campaign creative feed accepts GIFs and Text Carousel can render them", async () => {
  const api = await readFile(new URL("../src/app/api/advertising/active/route.ts", import.meta.url), "utf8");
  const media = await readFile(new URL("../src/lib/campaign-media.ts", import.meta.url), "utf8");
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(api, /webp\|jpg\|gif\|mp4\|webm/);
  assert.match(media, /webp\|jpg\|gif/);
  assert.match(home, /gif/);
});

test("announcement carousel uses orange background and white hover text", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = css.indexOf("/* Kejetia orange announcement carousel");
  const block = css.slice(start, start + 2600);
  assert.match(block, /background:\s*#F97316/i);
  assert.match(block, /color:\s*#ffffff/i);
  assert.match(block, /market-announcement-slide a:hover \{ color: #ffffff/i);
});
