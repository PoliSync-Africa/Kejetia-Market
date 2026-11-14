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

test("header brand image falls back to the local asset if the Next.js image optimizer fails", () => {
  const imageStart = homePage.indexOf('className="kejetia-brand-frame kejetia-brand-icon"');
  assert.notEqual(imageStart, -1);
  const imageEnd = homePage.indexOf("/>", imageStart);
  assert.notEqual(imageEnd, -1);
  const imageProps = homePage.slice(imageStart, imageEnd);
  assert.match(imageProps, /onError=\{\(event\) =>/);
  assert.ok(imageProps.includes('event.currentTarget.src = "/kejetia-logo-square-512.png"'));
  assert.ok(imageProps.includes('event.currentTarget.srcset = ""'));
});

test("storefront has a recoverable client error boundary", () => {
  assert.match(errorBoundary, /export default function GlobalErrorBoundary/);
  assert.match(errorBoundary, /onClick={reset}/);
  assert.match(errorBoundary, /window\.location\.reload\(\)/);
  assert.match(errorBoundary, /Your account and orders have not been changed/);
});
