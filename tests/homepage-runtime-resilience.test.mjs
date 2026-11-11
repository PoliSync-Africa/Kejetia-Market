import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const homePage = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const errorBoundary = readFileSync(new URL("../src/app/error.tsx", import.meta.url), "utf8");

test("storefront validates catalogue fields before using string methods", () => {
  assert.match(homePage, /typeof item\.category === "string"/);
  assert.match(homePage, /typeof item\.sellerName === "string"/);
  assert.match(homePage, /typeof item\.sellerStoreName === "string"/);
  assert.match(homePage, /typeof item\.brand === "string"/);
  assert.match(homePage, /typeof item\.name === "string"/);
  assert.match(homePage, /Number\.isFinite\(item\.price\)/);
});

test("storefront has a recoverable client error boundary", () => {
  assert.match(errorBoundary, /export default function GlobalErrorBoundary/);
  assert.match(errorBoundary, /onClick={reset}/);
  assert.match(errorBoundary, /window\.location\.reload\(\)/);
  assert.match(errorBoundary, /Your account and orders have not been changed/);
});
