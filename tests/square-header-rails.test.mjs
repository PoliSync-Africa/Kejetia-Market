import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

test("only the top-left and top-right corners of header rails are squared", () => {
  assert.match(css, /\.market-announcement-carousel[\s\S]*?border-top-left-radius:\s*0 !important;[\s\S]*?border-top-right-radius:\s*0 !important/);
  assert.match(css, /\.market-announcement-lane-primary[\s\S]*?border-top-left-radius:\s*0 !important;[\s\S]*?border-top-right-radius:\s*0 !important/);
  assert.doesNotMatch(css, /border-radius:\s*0 !important/);
  assert.doesNotMatch(css, /box-shadow:\s*none !important/);
});

test("square top-corner overrides load after existing header styles", () => {
  assert.match(layout, /import "\.\/storefront-header-control-refinement\.css";\s*import "\.\/square-header-rails\.css";/);
});
