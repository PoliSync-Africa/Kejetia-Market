import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const sellerRegisterPage = read("../src/app/seller/register/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");

test("buyer and vendor registration share the same account page", () => {
  assert.match(accountPage, /setSignupAccountType\("buyer"\)/);
  assert.match(accountPage, /setSignupAccountType\("seller"\)/);
  assert.match(accountPage, /params\.get\("accountType"\) === "seller"/);
  assert.match(sellerRegisterPage, /\/account\?mode=signup&accountType=seller&continue=seller/);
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
