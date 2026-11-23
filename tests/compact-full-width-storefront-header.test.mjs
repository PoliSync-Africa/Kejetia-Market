import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("desktop storefront header is compact and uses the full viewport width", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Approved storefront refinement: compact, edge-to-edge desktop header.");
  assert.notEqual(start, -1, "the final compact header refinement should exist");
  const fix = css.slice(start);
  assert.match(fix, /@media \(min-width: 1251px\)/);
  assert.match(fix, /\.header-main\.container\s*\{[\s\S]*?width: 100% !important;[\s\S]*?min-height: 60px !important;[\s\S]*?height: 60px !important;[\s\S]*?margin: 0 !important;/);
  assert.match(fix, /\.storefront-nav-inner\s*\{[\s\S]*?width: 100% !important;[\s\S]*?max-width: none !important;[\s\S]*?height: 40px !important;/);
  assert.match(fix, /\.kejetia-official-logo\s*\{[\s\S]*?max-height: 44px !important;/);
  assert.match(fix, /\.search-bar\s*\{[\s\S]*?height: 40px !important;/);
});

test("header refinement leaves responsive styles and announcement rotation markup intact", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(home, /market-announcement-carousel/);
  assert.match(home, /const HEADER_ANNOUNCEMENT_GROUPS = \[/);
  assert.match(home, /const activeAnnouncementSet = HEADER_ANNOUNCEMENT_GROUPS\[announcementIndex % HEADER_ANNOUNCEMENT_GROUPS\.length\]/);
  assert.match(home, /setAnnouncementIndex\(current => \(current \+ 1\) % 4\)/);
  assert.match(home, /announcementIndex % HEADER_ANNOUNCEMENT_GROUPS\.length/);
  assert.match(home, /setAnnouncementIndex/);
  assert.match(css, /@media\s*\(max-width:\s*760px\)/);
});
