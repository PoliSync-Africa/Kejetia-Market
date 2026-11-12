import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const onboardingPage = readFileSync(new URL("../src/app/seller/onboarding/page.tsx", import.meta.url), "utf8");
const completionPage = readFileSync(new URL("../src/app/seller/registration-complete/page.tsx", import.meta.url), "utf8");

test("seller onboarding uses five guarded form steps followed by a dedicated success page", () => {
  assert.match(onboardingPage, /const STEPS = \[([\s\S]*?)\];/);
  const steps = onboardingPage.match(/const STEPS = \[([\s\S]*?)\];/)?.[1] || "";
  assert.equal((steps.match(/\{ title:/g) || []).length, 5);
  assert.match(onboardingPage, /step === 2 && <section className="form-stack" aria-label="Password"/);
  assert.match(onboardingPage, /step === 3 && <section className="form-stack" aria-label="Shop and dispatch details"/);
  assert.match(onboardingPage, /step === 4 && <section className="form-stack" aria-label="Ghana Card verification and identity documents"/);
  assert.match(onboardingPage, /step === 4 && <section className="form-stack" aria-label="Eligibility consent and seller policies"/);
  assert.match(onboardingPage, /if \(step < STEPS\.length - 1\)/);
  assert.match(onboardingPage, /window\.location\.assign\("\/seller\/registration-complete\?/);
  assert.doesNotMatch(onboardingPage, /step === 5/);
});

test("seller registration success is displayed only after persisted pending status and shop name are fetched", () => {
  assert.match(completionPage, /fetch\("\/api\/seller\/onboard"/);
  assert.match(completionPage, /data\.status !== "pending"/);
  assert.match(completionPage, /typeof data\.storeName !== "string"/);
  assert.match(completionPage, /setShopName\(data\.storeName\.trim\(\)\.slice\(0, 100\)\)/);
  assert.match(completionPage, /Estimated review time: 5 business days/);
});
