import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const buyerSignupPage = read("../src/app/signup/page.tsx");
const sellerRegisterPage = read("../src/app/seller/register/page.tsx");
const sellerOnboardingPage = read("../src/app/seller/onboarding/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");

test("customer signup is natural and vendor registration uses the seven-step seller onboarding flow", () => {
  assert.ok(accountPage.includes('href="/signup"'));
  assert.match(accountPage, /params\.get\("accountType"\) === "seller"/);
  assert.match(accountPage, /window\.location\.replace\("\/seller\/onboarding"\)/);
  assert.doesNotMatch(accountPage, /className="auth-switch"/);
  assert.doesNotMatch(accountPage, /Buyer account|Create buyer account/);
  assert.match(accountPage, /Don&apos;t have an account\?/);
  assert.match(accountPage, /Already have an account\?/);
  assert.match(accountPage, /mode === "signin" \? "Welcome back" : "Create your account"/);
  assert.match(accountPage, /href="\/signup"/);
  assert.match(accountPage, /params\.get\("mode"\) === "signup"/);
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
  assert.match(sellerOnboardingPage, /title: "Payout Setup"/);
  assert.match(sellerOnboardingPage, /title: "Review & Submit"/);
  assert.match(sellerOnboardingPage, /step === 6 && <section className="form-stack seller-registration-review"/);
});
test("vendor registration requires email and mobile OTP verification before submit", () => {
  assert.match(accountPage, /\/api\/seller\/email-verification\/request/);
  assert.match(accountPage, /\/api\/seller\/email-verification\/verify/);
  assert.match(accountPage, /\/api\/seller\/phone-verification\/request/);
  assert.match(accountPage, /\/api\/seller\/phone-verification\/verify/);
  assert.match(accountPage, /emailVerificationChallengeId/);
  assert.match(accountPage, /phoneVerificationChallengeId/);
  assert.match(sellerOnboardingPage, /\/api\/seller\/email-verification\/request/);
  assert.match(sellerOnboardingPage, /\/api\/seller\/phone-verification\/request/);
  assert.match(sellerOnboardingPage, /Verify your mobile number before continuing/);
  assert.match(sellerOnboardingPage, /disabled=\{busy \|\| !emailVerificationToken \|\| !phoneVerificationToken\}/);
  assert.match(signupRoute, /Verify your email address before submitting your seller registration/);
  assert.match(signupRoute, /Verify your mobile number before submitting your seller registration/);
});

test("signup links use Kejetia brand orange and OTP buttons activate only for valid contact details", () => {
  assert.ok(accountPage.includes('href="/signup" style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }}'));
  assert.ok(accountPage.includes('style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }} onClick={() => { setMode("signin")'));
  assert.match(accountPage, /isValidSignupEmail =/);
  assert.match(accountPage, /test\(form\.email\.trim\(\)\)/);
  assert.ok(accountPage.includes("isValidSignupPhone = /^0[25][0-9]{8}$/"));
  assert.match(accountPage, /isValidSignupEmail \? "button-primary" : "button-soft"/);
  assert.match(accountPage, /isValidSignupPhone \? "button-primary" : "button-soft"/);
  assert.match(accountPage, /disabled=\{contactVerificationBusy \|\| !isValidSignupEmail\}/);
  assert.match(accountPage, /!emailVerified \|\| !isValidSignupPhone/);
});

test("all accounts require email and Ghana mobile OTP verification", () => {
  assert.match(accountPage, /Both an email address and a Ghana mobile number are required/);
  assert.match(accountPage, /Verify Ghana mobile number \(required\)/);
  assert.doesNotMatch(accountPage, /Verify Ghana mobile number \(optional\)/);
  assert.match(accountPage, /if \(!phoneVerified \|\| !phoneVerificationChallengeId \|\| !phoneVerificationToken\)/);
  assert.match(accountPage, /phoneVerificationChallengeId,\s*phoneVerificationToken/);
  assert.match(accountPage, /<div className="contact-verification-panel form-grid-full">/);
  assert.match(accountPage, /emailVerificationChallengeId,\s*emailVerificationToken/);
  assert.match(accountPage, /required\s+readOnly=\{emailVerified\}/);
  assert.match(accountPage, /required\s+readOnly=\{phoneVerified\}/);
  assert.match(buyerSignupPage, /Verify Ghana mobile \(required\)/);
  assert.doesNotMatch(buyerSignupPage, /Mobile OTP is optional for buyer accounts/);
  assert.match(buyerSignupPage, /if \(!phoneVerified \|\| !phoneChallengeId \|\| !phoneToken\)/);
  assert.match(buyerSignupPage, /phoneVerificationChallengeId: phoneChallengeId, phoneVerificationToken: phoneToken/);
  assert.match(signupRoute, /Both an email address and a Ghana mobile number are required/);
  assert.match(signupRoute, /Verify your email address before creating your account/);
  assert.doesNotMatch(signupRoute, /Buyer phone verification is optional/);
  assert.match(signupRoute, /if \(!phoneVerificationChallengeId \|\| !phoneVerificationToken\)/);
  assert.match(signupRoute, /verified: true,/);
  assert.match(signupRoute, /emailVerificationRequired: false/);
  assert.match(signupRoute, /verificationTokenHash: emailVerificationTokenHash/);
  assert.match(signupRoute, /verificationTokenHash: tokenHash/);
  assert.match(accountPage, /Choose a password with an uppercase letter, a lowercase letter, a number and a special character/);
  assert.match(accountPage, /form\.password !== form\.confirmPassword/);
});

test("signup rate limiting trusts only the Cloudflare client IP and production fails closed without it", () => {
  assert.match(signupRoute, /getTrustedClientIp\(request\)/);
  assert.match(signupRoute, /process\.env\.NODE_ENV === "production" && !trustedIp/);
  assert.doesNotMatch(signupRoute, /request\.headers\.get\("x-forwarded-for"\)/);
  assert.doesNotMatch(signupRoute, /request\.headers\.get\("x-real-ip"\)/);
});

test("deletion cancellation cannot clear a generic account suspension", () => {
  const signinRoute = read("../src/app/api/auth/signin/route.ts");
  const lifecycleRoute = read("../src/app/api/account/lifecycle/route.ts");
  const settingsRoute = read("../src/app/api/account/settings/route.ts");
  assert.match(signinRoute, /disabledByAccountDeletion === true/);
  assert.match(signinRoute, /if \(user && user\.disabledAt && !cancellableDeletion\)/);
  assert.match(lifecycleRoute, /disabledByAccountDeletion: true/);
  assert.match(settingsRoute, /disabledByAccountDeletion: true/);
});
