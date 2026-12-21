import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const onboardingPage = readFileSync(new URL("../src/app/seller/onboarding/page.tsx", import.meta.url), "utf8");
const completionPage = readFileSync(new URL("../src/app/seller/registration-complete/page.tsx", import.meta.url), "utf8");

test("seller onboarding has six guarded stages and a separate persisted-success confirmation", () => {
  const steps = onboardingPage.match(/const STEPS = \[([\s\S]*?)\];/)?.[1] || "";
  assert.equal((steps.match(/\{ title:/g) || []).length, 6);
  assert.match(onboardingPage, /title: "Personal Details"/);
  assert.match(onboardingPage, /title: "Verify Contact"/);
  assert.match(onboardingPage, /title: "Business Details"/);
  assert.match(onboardingPage, /title: "Optional Identity Verification"/);
  assert.match(onboardingPage, /title: "Eligibility Consent"/);
  assert.doesNotMatch(onboardingPage, /title: "Payout Setup"/);
  assert.match(onboardingPage, /title: "Review & Submit"/);
  assert.match(onboardingPage, /step === 3 && <section className="form-stack" aria-label="Ghana Card verification and identity documents">/);
  assert.match(onboardingPage, /step === 4 && <section className="form-stack" aria-label="Eligibility consent and vendor policies">/);
  assert.match(onboardingPage, /step === 5 && <section className="form-stack seller-registration-review" aria-label="Review and submit vendor registration">/);
  assert.match(onboardingPage, /if \(step < STEPS\.length - 1\)/);
});

test("seller registration success is shown only after persisted approved status and shop name are fetched", () => {
  assert.match(completionPage, /fetch\("\/api\/seller\/onboard"/);
  assert.match(completionPage, /data\.status !== "approved"/);
  assert.match(completionPage, /typeof data\.storeName !== "string"/);
  assert.match(completionPage, /setShopName\(data\.storeName\.trim\(\)\.slice\(0, 100\)\)/);
  assert.match(completionPage, /Your Vendor Centre is ready/);
  assert.match(completionPage, /listing moderation/);
});
