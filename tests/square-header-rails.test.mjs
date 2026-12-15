import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

test("header framing and announcement bands use square edges", () => {
  assert.match(css, /\.market-announcement-carousel[\s\S]*?border-radius:\s*0 !important/);
  assert.match(css, /\.market-announcement-lane-primary[\s\S]*?border-bottom-right-radius:\s*0 !important/);
  assert.match(css, /\.header-main\.container[\s\S]*?border-radius:\s*0 !important/);
  assert.match(css, /clip-path:\s*none !important/);
});

test("square header overrides load after existing header styles", () => {
  assert.match(layout, /import "\.\/storefront-header-control-refinement\.css";\s*import "\.\/square-header-rails\.css";/);
});
