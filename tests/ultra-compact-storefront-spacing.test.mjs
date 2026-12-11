import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");

test("announcement carousel is compact with two equal-height ticker rows", () => {
  assert.match(css, /market-announcement-carousel\s*\{[\s\S]*?height:\s*56px !important/);
  assert.match(css, /market-announcement-lane-primary,[\s\S]*?market-announcement-lane-services\s*\{[\s\S]*?flex:\s*0 0 28px !important/);
});

test("main shopping controls and category strip have compact fixed desktop heights", () => {
  assert.match(css, /\.header-main\.container\s*\{[\s\S]*?height:\s*48px !important/);
  assert.match(css, /\.kejetia-benefits-strip,[\s\S]*?\.trust-inner\s*\{[\s\S]*?height:\s*30px !important/);
});

test("mobile header remains responsive and does not force a fixed-height controls row", () => {
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.header-main\.container\s*\{[\s\S]*?height:\s*auto !important/);
});
