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
  assert.match(homePage, /activeCollectionStatus === "loading" \? t\("loadingProducts"\)/);
  assert.match(homePage, /activeCollectionStatus === "error" \?/);
  assert.match(homePage, /activeCollectionStatus === "loading" \? <>[\s\S]*?t\("loadingProducts"\)/);
  assert.match(homePage, /activeCollectionStatus === "error" \?/);
  assert.match(homePage, /spotlightCollection === "featured" && catalogue.length === 0 \?/);
  assert.match(homePage, /emptyCatalogueTitle:/);
  assert.match(homePage, /emptyCatalogueDescription:/);
  assert.ok(homePage.includes('href="/seller/onboarding"'));
});

test("official homepage header logo bypasses the failing Next.js image optimizer", () => {
  const imageStart = homePage.indexOf('className="kejetia-official-logo"');
  assert.notEqual(imageStart, -1);
  const imageEnd = homePage.indexOf("/>", imageStart);
  assert.notEqual(imageEnd, -1);
  const image = homePage.slice(imageStart, imageEnd);
  assert.match(image, /src="\/kejetia-market-logo-1140\.webp"/);
  assert.match(image, /alt="KEJETIA MARKET ONLINE SHOPPING MALL"/);
  assert.ok(image.includes("unoptimized"));
});

test("storefront has a recoverable client error boundary", () => {
  assert.match(errorBoundary, /export default function GlobalErrorBoundary/);
  assert.match(errorBoundary, /onClick={reset}/);
  assert.match(errorBoundary, /window\.location\.reload\(\)/);
  assert.match(errorBoundary, /Your account and orders have not been changed/);
});


test("homepage server catalogue state distinguishes a confirmed empty catalogue from database unavailability", () => {
  const homeRoute = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
  const seoProducts = readFileSync(new URL("../src/lib/homepage-seo-products.ts", import.meta.url), "utf8");
  assert.match(homeRoute, /getHomepageProductLinksResult/);
  assert.match(homeRoute, /initialCatalogueStatus=\{initialCatalogueStatus\}/);
  assert.match(seoProducts, /status: "available" \| "empty" \| "unavailable"/);
  assert.match(seoProducts, /status: "unavailable", links: \[\]/);
  assert.match(seoProducts, /"vendorSubscription\.currentPeriodEndAt": \{ \$gt: now \}/, "filter expired subscriptions in the database before materializing seller profiles");
  assert.match(seoProducts, /status: "empty", links: \[\]/);
  assert.match(homePage, /initialCatalogueStatus === "empty" \? "loaded" : initialCatalogueStatus === "unavailable" \? "error" : "loading"/);
});
