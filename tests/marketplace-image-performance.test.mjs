import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("marketplace images bypass the app optimizer for remote media and retain responsive sizing", () => {
  const component = read("../src/components/MarketplaceImage.tsx");
  assert.match(component, /unoptimized=\{isRemoteImage\}/);
  assert.match(component, /sizes = "\(max-width: 640px\) 45vw, 300px"/);
  assert.match(component, /width=\{width \?\? 300\}/);
  assert.match(component, /height=\{height \?\? 300\}/);
});

test("Unsplash image transformations stay at the source CDN with bounded dimensions and quality", () => {
  const component = read("../src/components/MarketplaceImage.tsx");
  assert.match(component, /imageUrl\.hostname !== "images\.unsplash\.com"/);
  assert.match(component, /Math\.min\(1600, Math\.max\(320,/);
  assert.match(component, /imageUrl\.searchParams\.set\("auto", "format"\)/);
  assert.match(component, /imageUrl\.searchParams\.set\("fit", "max"\)/);
  assert.match(component, /imageUrl\.searchParams\.set\("q", "90"\)/);
});

test("failed or missing product media falls back to the local placeholder", () => {
  const component = read("../src/components/MarketplaceImage.tsx");
  assert.match(component, /fallbackSrc = "\/assets\/product-image-placeholder\.svg"/);
  assert.match(component, /failedSrc === preferredSrc \? fallbackSrc : preferredSrc/);
  assert.match(component, /if \(currentSrc !== fallbackSrc\) setFailedSrc\(preferredSrc\)/);
});

test("Next image remote configuration only allows the approved Unsplash host and configured HTTPS R2 base", () => {
  const config = read("../next.config.ts");
  assert.match(config, /parsed\.protocol !== "https:"/);
  assert.match(config, /hostname: "images\.unsplash\.com"/);
  assert.match(config, /\.\.\.\(r2PublicImagePattern \? \[r2PublicImagePattern\] : \[\]\)/);
  assert.doesNotMatch(config, /hostname:\s*"\*"/);
});

test("global typography avoids a render-blocking Google Fonts stylesheet import", () => {
  const layout = read("../src/app/layout.tsx");
  const styles = read("../src/app/globals.css");
  assert.doesNotMatch(layout, /fonts\.googleapis\.com\/css/);
  assert.doesNotMatch(styles, /@import\s+url\(['"]https?:\/\/fonts\.googleapis\.com/);
});
