import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const sellerRegisterPage = read("../src/app/seller/register/page.tsx");
const sellerOnboardingPage = read("../src/app/seller/onboarding/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");

test("customer signup is natural and vendor registration uses the six-step onboarding flow", () => {
  assert.match(accountPage, /setSignupAccountType\("buyer"\)/);
  assert.match(accountPage, /params\.get\("accountType"\) === "seller"/);
  assert.match(accountPage, /window\.location\.replace\("\/seller\/onboarding"\)/);
  assert.doesNotMatch(accountPage, /className="auth-switch"/);
  assert.doesNotMatch(accountPage, /Buyer account|Create buyer account/);
  assert.match(accountPage, /Don&apos;t have an account\?/);
  assert.match(accountPage, /Already have an account\?/);
  assert.match(accountPage, /mode === "signin" \? "Welcome back" : "Create your account"/);
  assert.match(accountPage, /setSignupAccountType\("buyer"\); setMode\("signup"\)/);
  assert.match(accountPage, /setMode\("signin"\); setMessage\(""/);
  assert.match(accountPage, /Want to sell on Kejetia Market Online Shopping Mall\?/);
  assert.match(accountPage, /href="\/seller\/onboarding"/);
  assert.match(sellerRegisterPage, /redirect\("\/seller\/onboarding"\)/);
  assert.match(sellerOnboardingPage, /const STEPS = \[/);
  assert.match(sellerOnboardingPage, /title: "Personal Details"/);
  assert.match(sellerOnboardingPage, /title: "Verify Contact"/);
  assert.match(sellerOnboardingPage, /title: "Business Details"/);
  assert.match(sellerOnboardingPage, /title: "Ghana Card Verification"/);
  assert.match(sellerOnboardingPage, /title: "Eligibility Consent"/);
  assert.match(sellerOnboardingPage, /title: "Review & Submit"/);
});
test("vendor registration requires email and mobile OTP verification before submit", () => {
  assert.match(accountPage, /\/api\/seller\/email-verification\/request/);
  assert.match(accountPage, /\/api\/seller\/email-verification\/verify/);
  assert.match(accountPage, /\/api\/seller\/phone-verification\/request/);
  assert.match(accountPage, /\/api\/seller\/phone-verification\/verify/);
  assert.match(accountPage, /emailVerificationChallengeId/);
  assert.match(accountPage, /phoneVerificationChallengeId/);
  assert.match(accountPage, /Verify both your email address and Ghana mobile number/);
  assert.match(signupRoute, /Verify your email address before submitting your seller registration/);
  assert.match(signupRoute, /Verify your mobile number before submitting your seller registration/);
});

test("buyer signup asks for at least one contact method and uses strong password validation", () => {
  assert.match(accountPage, /Enter an email address, a phone number, or both/);
  assert.match(accountPage, /Choose a password with an uppercase letter, a lowercase letter, a number and a special character/);
  assert.match(accountPage, /form\.password !== form\.confirmPassword/);
});
