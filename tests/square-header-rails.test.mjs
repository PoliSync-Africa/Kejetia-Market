import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const premium = readFileSync(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

test("square top-corner fix overrides the premium header's more-specific rounded clipping", () => {
  assert.match(premium, /main\.storefront-rebuild-v1 \.header\s*\{[\s\S]*?border-top-left-radius:\s*25px !important;[\s\S]*?overflow:\s*hidden !important/);
  assert.match(premium, /main\.storefront-rebuild-v1 \.header \.market-announcement-carousel\s*\{[\s\S]*?border-top-left-radius:\s*24px !important/);
  assert.match(css, /main\.storefront-rebuild-v1 \.header\s*\{[^}]*border-top-left-radius:\s*0 !important;[^}]*border-top-right-radius:\s*0 !important/s);
  assert.match(css, /main\.storefront-rebuild-v1 \.header \.market-announcement-carousel\s*\{[^}]*border-top-left-radius:\s*0 !important;[^}]*border-top-right-radius:\s*0 !important/s);
});

test("announcement bar and both ticker lanes have square top corners", () => {
  assert.match(css, /\.market-announcement-carousel[\s\S]*?border-top-left-radius:\s*0 !important;[\s\S]*?border-top-right-radius:\s*0 !important/);
  assert.match(css, /\.market-announcement-lane-primary[\s\S]*?border-top-left-radius:\s*0 !important;[\s\S]*?border-top-right-radius:\s*0 !important/);
  assert.match(css, /\.market-announcement-lane-services[\s\S]*?border-top-left-radius:\s*0 !important;[\s\S]*?border-top-right-radius:\s*0 !important/);
  assert.match(css, /background-clip:\s*border-box !important/);
  assert.match(css, /Kejetia marketplace visual system — final presentation layer/);
  assert.match(css, /box-shadow:\s*none !important/);
});

test("square top-corner overrides load after existing header styles", () => {
  assert.match(layout, /import "\.\/storefront-header-control-refinement\.css";\s*import "\.\/square-header-rails\.css";/);
});
