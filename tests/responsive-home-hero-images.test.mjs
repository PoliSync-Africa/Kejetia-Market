import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage collection hero uses responsive source-CDN image delivery", () => {
  const homepage = read("../src/app/HomePageClient.tsx");
  const component = read("../src/components/ResponsiveUnsplashImage.tsx");
  assert.match(homepage, /<ResponsiveUnsplashImage[\s\S]*?src=\{slide\.image\}/);
  assert.doesNotMatch(homepage, /<Image className="fresh-home-card-image" src=\{slide\.image\}[^>]*unoptimized/);
  assert.match(component, /srcSet:\s*responsiveSources/);
  assert.match(component, /sizes:\s*responsiveSources/);
  assert.match(component, /images\.unsplash\.com/);
  assert.match(component, /\[320, 640, 960, 1200\]/);
});

test("responsive source-CDN image delivery does not route Unsplash assets through the app optimizer", () => {
  const component = read("../src/components/ResponsiveUnsplashImage.tsx");
  assert.match(component, /searchParams\.set\("auto", "format"\)/);
  assert.match(component, /searchParams\.set\("q", "75"\)/);
  assert.match(component, /fetchPriority:\s*priority \? "high" : "auto"/);
  assert.match(component, /loading:\s*priority \? "eager" : "lazy"/);
});
