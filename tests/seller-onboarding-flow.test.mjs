import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const onboardingPage = readFileSync(new URL("../src/app/seller/onboarding/page.tsx", import.meta.url), "utf8");
const completionPage = readFileSync(new URL("../src/app/seller/registration-complete/page.tsx", import.meta.url), "utf8");

test("legacy onboarding redirects to the single-screen Sell flow with guarded listing submission", () => {
  const sellPage = readFileSync(new URL("../src/app/sell/page.tsx", import.meta.url), "utf8");
  const listingsApi = readFileSync(new URL("../src/app/api/listings/route.ts", import.meta.url), "utf8");
  assert.match(onboardingPage, /redirect\\("\\/sell"\\)/);
  assert.match(sellPage, /fetch\\("\\/api\\/auth\\/me"/);
  assert.match(sellPage, /I confirm that I am at least 21 years old/);
  assert.match(sellPage, /Submit listing for review/);
  assert.match(listingsApi, /status: "pending_review"/);
  assert.match(listingsApi, /ageConfirmed/);
});
test("seller registration success is shown only after persisted approved status and shop name are fetched", () => {
  assert.match(completionPage, /fetch\("\/api\/seller\/onboard"/);
  assert.match(completionPage, /data\.status !== "approved"/);
  assert.match(completionPage, /typeof data\.storeName !== "string"/);
  assert.match(completionPage, /setShopName\(data\.storeName\.trim\(\)\.slice\(0, 100\)\)/);
  assert.match(completionPage, /Your Vendor Centre is ready/);
  assert.match(completionPage, /listing moderation/);
});
