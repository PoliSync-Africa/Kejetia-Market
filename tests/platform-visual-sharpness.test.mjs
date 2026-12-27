import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const layout = readFileSync("src/app/layout.tsx", "utf8");
const stylesheet = readFileSync("src/app/platform-visual-sharpness.css", "utf8");

test("platform sharpness stylesheet is loaded after existing global styles", () => {
  const importLine = 'import "./platform-visual-sharpness.css";';
  assert.ok(layout.includes(importLine), "root layout must import the sharpness stylesheet");
  assert.ok(
    layout.indexOf(importLine) > layout.indexOf('import "./kejetia-updates-20261220.css";'),
    "sharpness overrides must load after the existing global styles"
  );
});

test("platform sharpness stylesheet preserves native image resampling and precise SVG rendering", () => {
  assert.match(stylesheet, /image-rendering:\s*auto/);
  assert.match(stylesheet, /\.product-image img[\s\S]*?filter:\s*none\s*!important/);
  assert.doesNotMatch(stylesheet, /(^|\n)img\s*\{[^}]*filter:\s*none\s*!important/s);
  assert.match(stylesheet, /shape-rendering:\s*geometricPrecision/);
  assert.match(stylesheet, /text-rendering:\s*optimizeLegibility/);
});

test("authentication form surface does not apply backdrop blur to content", () => {
  assert.match(stylesheet, /\.app-page\.account-auth-wallpaper \.seller-wizard-card[\s\S]*?backdrop-filter:\s*none\s*!important/);
});

test("sticky storefront header is opaque and never applies backdrop blur", () => {
  const headerRule = stylesheet.match(
    /html body main\.storefront-rebuild-v1 > header\.header,\s*html body main\.storefront-rebuild-v1 \.header\s*\{([^}]*)\}/s
  );

  assert.ok(headerRule, "storefront header override must target the rendered header");
  assert.match(headerRule[1], /background-color:\s*#fff\s*!important/);
  assert.match(headerRule[1], /-webkit-backdrop-filter:\s*none\s*!important/);
  assert.match(headerRule[1], /backdrop-filter:\s*none\s*!important/);
  assert.doesNotMatch(headerRule[1], /backdrop-filter:\s*blur\(/);
});
