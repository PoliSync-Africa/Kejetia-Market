import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const buyerPage = read("../src/app/signup/page.tsx");
const signupApi = read("../src/app/api/auth/signup/route.ts");
const emailRequest = read("../src/app/api/seller/email-verification/request/route.ts");
const accountPage = read("../src/app/account/page.tsx");

test("buyer signup requires verified email but allows phone verification to be skipped", () => {
  assert.match(buyerPage, /Verify your email \(required\)/);
  assert.match(buyerPage, /emailVerificationChallengeId: emailChallengeId/);
  assert.match(buyerPage, /emailVerificationToken: emailToken/);
  assert.match(buyerPage, /Ghana mobile number \(optional\)/);
  assert.match(buyerPage, /You can skip this step and verify your phone later in account settings/);
  assert.doesNotMatch(buyerPage, /if \(!phoneVerified \|\| !phoneChallengeId \|\| !phoneToken\)/);
});

test("server enforces email verification and requires phone OTP only for sellers or explicitly requested buyer verification", () => {
  assert.match(signupApi, /if \(!googleSubject\) \{[\s\S]*?if \(!emailVerificationChallengeId \|\| !emailVerificationToken\)/);
  assert.match(signupApi, /if \(wantsSeller \|\| phoneVerificationChallengeId \|\| phoneVerificationToken\)/);
  assert.match(signupApi, /if \(!email \|\| \(wantsSeller && !phone\)\)/);
  assert.match(signupApi, /const phoneVariants = wantsSeller && phone/);
  assert.match(signupApi, /\(\(wantsSeller \|\| phoneVerificationRecord\) && phone \? \{ phone \} : \{\}\)/);
  assert.match(signupApi, /\(phone \? \(normalizeGhanaMobilePhone\(phoneDigits\) \|\| ""\) : ""\)/);
});

test("buyer email OTP uses personal-account wording while seller emails retain seller wording", () => {
  assert.match(buyerPage, /accountType: "buyer"/);
  assert.match(emailRequest, /const isBuyerSignup = body\.accountType === "buyer"/);
  assert.match(emailRequest, /isBuyerSignup \? "Your Kejetia Market email verification code"/);
  assert.match(emailRequest, /isBuyerSignup \? "personal account" : "seller registration"/);
  assert.doesNotMatch(emailRequest, /subject: "Your Kejetia Market seller verification code"/);
});

test("signup guidance explains phone verification can happen later", () => {
  assert.match(accountPage, /Email verification is required before creating your account/);
  assert.match(accountPage, /phone is optional; you can verify it later in account settings/i);
});
