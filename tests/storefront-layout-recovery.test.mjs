import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("storefront campaign sections use responsive full-width grids and readable content flow", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Storefront recovery: align the homepage to the viewport and restore clean campaign layouts.");
  assert.notEqual(start, -1, "the storefront layout recovery layer should exist");
  const fix = css.slice(start);
  assert.match(fix, /\.homepage-campaign-layout\s*\{[\s\S]*?width:\s*100% !important;/);
  assert.match(fix, /\.campaign-premium-grid,[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\) !important;/);
  assert.match(fix, /\.campaign-deal-tiles\.container\s*\{[\s\S]*?display:\s*grid !important;/);
  assert.match(fix, /\.campaign-brand-empty\s*\{[\s\S]*?flex-wrap:\s*wrap !important;/);
  assert.match(fix, /@media \(max-width: 760px\)[\s\S]*?\.campaign-premium-reference-grid\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) !important;/);
});

test("storefront layout recovery preserves announcement rotation and existing promotion markup", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /market-announcement-carousel/);
  assert.match(home, /announcementIndex === 0/);
  assert.match(home, /announcementIndex === 1/);
  assert.match(home, /announcementIndex === 2/);
  assert.match(home, /setAnnouncementIndex/);
  assert.match(home, /campaign-premium-reference-grid/);
  assert.match(home, /campaign-brand-spotlight/);
});

test("final storefront repair prevents campaign copy from collapsing and keeps the header compact and full width", async () => {
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Final storefront rendering repair:");
  assert.notEqual(start, -1, "the final rendering repair layer should exist");
  const fix = css.slice(start);
  assert.match(fix, /\.header \.header-main\.container[\s\S]*?height:\s*74px !important;/);
  assert.match(fix, /\.homepage-campaign-layout \.campaign-deal-tiles > \.campaign-deal-tile[\s\S]*?flex-direction:\s*column !important;/);
  assert.match(fix, /\.campaign-brand-spotlight \.campaign-brand-empty[\s\S]*?flex-direction:\s*column !important;/);
  assert.match(fix, /\.campaign-seasonal-banner \.campaign-seasonal-empty > span[\s\S]*?flex-direction:\s*column !important;/);
  assert.match(fix, /\.campaign-seller-ctas \.campaign-seller-cta > span:last-child[\s\S]*?flex-direction:\s*column !important;/);
  assert.match(fix, /@media \(max-width: 760px\)[\s\S]*?\.campaign-deal-tiles\.container[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\) !important;/);
});
