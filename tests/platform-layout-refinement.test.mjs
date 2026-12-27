import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("the application loads one final shared professional layout layer", async () => {
  const layout = await read("../src/app/layout.tsx");
  const css = await read("../src/app/platform-layout-refinement.css");
  assert.match(layout, /import "\.\/platform-layout-refinement\.css";/);
  assert.match(css, /--km-page-max/);
  assert.match(css, /--km-space-page/);
  assert.match(css, /\.app-page \.app-shell/);
  assert.match(css, /\.page-title/);
  assert.match(css, /\.dashboard-card/);
  assert.match(css, /@media \(max-width: 760px\)/);
});

test("Vendor Centre uses a concise dashboard heading instead of oversized marketing copy", async () => {
  const seller = await read("../src/app/seller/page.tsx");
  assert.match(seller, /<h1>Vendor dashboard<\/h1>/);
  assert.doesNotMatch(seller, /<h1>Build your shop\.<\/h1>/);
});

test("Vendor Centre navigation and subscription cards use compact consistent geometry", async () => {
  const css = await read("../src/app/platform-layout-refinement.css");
  assert.match(css, /\.vendor-centre-nav/);
  assert.match(css, /\.vendor-subscription-panel/);
  assert.match(css, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /font-size: clamp\(24px, 2vw, 30px\)/);
  assert.match(css, /font-weight: 600/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
});

test("shared page headings, action groups, cards, forms and tables have restrained defaults", async () => {
  const css = await read("../src/app/platform-layout-refinement.css");
  for (const selector of [".page-title", ".page-title h1", ".page-title p", ".button", ".dashboard-card", ".card-heading", ".form-stack", "table"]) {
    assert.ok(css.includes(selector), `Missing shared refinement for ${selector}`);
  }
  assert.match(css, /font-size: 14px/);
  assert.match(css, /line-height: 1\.5/);
  assert.match(css, /border-radius: 8px/);
});
