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

test("storefront distinguishes loading, catalogue failure, empty approved catalogue, and filtered no-results", () => {
  assert.match(homePage, /catalogueStatus === "loading" \? t\("loadingProducts"\)/);
  assert.match(homePage, /catalogueStatus === "error" \?/);
  assert.match(homePage, /catalogue.length === 0 \?/);
  assert.match(homePage, /emptyCatalogueTitle:/);
  assert.match(homePage, /emptyCatalogueDescription:/);
  assert.ok(homePage.includes('href="/seller/onboarding"'));
});

test("header brand image bypasses the failing Next.js image optimizer", () => {
  const imageStart = homePage.indexOf('className="kejetia-brand-frame kejetia-brand-icon"');
  assert.notEqual(imageStart, -1);
  const imageEnd = homePage.indexOf("/>", imageStart);
  assert.notEqual(imageEnd, -1);
  assert.ok(homePage.slice(imageStart, imageEnd).includes("unoptimized"));
});

test("storefront has a recoverable client error boundary", () => {
  assert.match(errorBoundary, /export default function GlobalErrorBoundary/);
  assert.match(errorBoundary, /onClick={reset}/);
  assert.match(errorBoundary, /window\.location\.reload\(\)/);
  assert.match(errorBoundary, /Your account and orders have not been changed/);
});
