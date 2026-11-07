import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const typography = readFileSync(new URL("../src/app/typography.css", import.meta.url), "utf8");

test("professional typography stylesheet is loaded after existing storefront styles", () => {
  const existing = layout.indexOf('import "./pro-storefront.css";');
  const typographyImport = layout.indexOf('import "./typography.css";');
  assert.ok(existing >= 0);
  assert.ok(typographyImport > existing);
});

test("retail typography defines readable body, product, price and mobile sizes", () => {
  assert.match(typography, /font-family: Arial, Helvetica, sans-serif/);
  assert.match(typography, /font-size: 0\.9375rem/);
  assert.match(typography, /\.product-info h3[\s\S]*?font-size: 0\.9375rem/);
  assert.match(typography, /\.product-price b[\s\S]*?font-size: 1\.125rem/);
  assert.match(typography, /@media \(max-width: 600px\)/);
  assert.match(typography, /:focus-visible/);
});
