import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const onboardingPage = readFileSync(new URL("../src/app/seller/onboarding/page.tsx", import.meta.url), "utf8");
const completionPage = readFileSync(new URL("../src/app/seller/registration-complete/page.tsx", import.meta.url), "utf8");

test("seller onboarding is one screen with a personal quick path and optional shop details", () => {
  assert.doesNotMatch(onboardingPage, /const STEPS = \[/);
  assert.match(onboardingPage, /Post without a shop/);
  assert.match(onboardingPage, /Set up a shop \(optional\)/);
  assert.match(onboardingPage, /fetch\("\/api\/seller\/activate"/);
  assert.match(onboardingPage, /aria-label="Customer contact options"/);
  assert.match(onboardingPage, /Use one phone number for both calls and WhatsApp/);
  assert.match(onboardingPage, /GHANA_REGIONS/);
  assert.doesNotMatch(onboardingPage, /payoutMethod|ghanaCardNumber|passportPhoto|trainingCourse/);
});
test("seller registration success is shown only after persisted approved status and shop name are fetched", () => {
  assert.match(completionPage, /fetch\("\/api\/seller\/onboard"/);
  assert.match(completionPage, /data\.status !== "approved"/);
  assert.match(completionPage, /typeof data\.storeName !== "string"/);
  assert.match(completionPage, /setShopName\(data\.storeName\.trim\(\)\.slice\(0, 100\)\)/);
  assert.match(completionPage, /Your Vendor Centre is ready/);
  assert.match(completionPage, /listing moderation/);
});
