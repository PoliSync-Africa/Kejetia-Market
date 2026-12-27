import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const buyerSignupPage = read("../src/app/signup/page.tsx");
const sellerRegisterPage = read("../src/app/seller/register/page.tsx");
const sellerOnboardingPage = read("../src/app/seller/onboarding/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");

test("customer signup is natural and seller setup is one screen with an optional shop", () => {
  assert.ok(accountPage.includes('href={signupContinuation || "/signup"}'));
  assert.match(accountPage, /params\.get\("accountType"\) === "seller"/);
  assert.match(accountPage, /window\.location\.replace\("\/sell"\)/);
  assert.doesNotMatch(accountPage, /className="auth-switch"/);
  assert.doesNotMatch(accountPage, /Buyer account|Create buyer account/);
  assert.match(accountPage, /Don&apos;t have an account\?/);
  assert.match(accountPage, /Already have an account\?/);
  assert.match(accountPage, /mode === "signin" \? "Welcome back" : "Create your account"/);
  assert.ok(accountPage.includes('href={signupContinuation || "/signup"}'));
  assert.match(accountPage, /params\.get\("mode"\) === "signup"/);
  assert.match(accountPage, /setMode\("signin"\); setMessage\(""/);
  assert.match(accountPage, /Want to sell on Kejetia Online Mall\?/);
  assert.match(accountPage, /href="\/sell"/);
  assert.match(sellerRegisterPage, /redirect\(\"\/sell\"\)/);
  assert.doesNotMatch(sellerOnboardingPage, /const STEPS = \[/);
  assert.match(sellerOnboardingPage, /Post without a shop/);
  assert.match(sellerOnboardingPage, /Set up a shop \(optional\)/);
  assert.match(sellerOnboardingPage, /Use one phone number for both calls and WhatsApp/);
  assert.match(sellerOnboardingPage, /fetch\("\/api\/seller\/activate"/);
  assert.doesNotMatch(sellerOnboardingPage, /payoutMethod|ghanaCardNumber|passportPhoto|trainingCourse/);
});
test("registration requires email OTP only and never requests phone OTP", () => {
  assert.match(accountPage, /\/api\/seller\/email-verification\/request/);
  assert.match(accountPage, /\/api\/seller\/email-verification\/verify/);
  assert.doesNotMatch(accountPage, /\/api\/seller\/phone-verification/);
  assert.match(accountPage, /emailVerificationChallengeId/);
  assert.doesNotMatch(accountPage, /phoneVerificationChallengeId|phoneVerificationToken/);
  assert.doesNotMatch(sellerOnboardingPage, /\/api\/seller\/email-verification\/request|\/api\/seller\/email-verification\/verify|\/api\/seller\/phone-verification|SMS verification code|phoneVerificationToken/);
  assert.match(sellerOnboardingPage, /fetch\("\/api\/seller\/activate"/);
  assert.match(signupRoute, /Verify your email address before submitting your seller registration/);
  assert.doesNotMatch(signupRoute, /Verify your mobile number before submitting your seller registration|phoneVerificationChallengeId|phoneVerificationToken/);
});

test("signup links use Kejetia brand orange and OTP buttons activate only for valid contact details", () => {
  assert.ok(accountPage.includes('href={signupContinuation || "/signup"} style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }}'));
  assert.ok(accountPage.includes('style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }} onClick={() => { setMode("signin")'));
  assert.match(accountPage, /isValidSignupEmail =/);
  assert.match(accountPage, /test\(form\.email\.trim\(\)\)/);

  assert.match(accountPage, /isValidSignupEmail \? "button-primary" : "button-soft"/);

  assert.match(accountPage, /disabled=\{contactVerificationBusy \|\| !isValidSignupEmail\}/);

});

test("buyer signup requires email OTP and keeps phone OTP out of registration", () => {
  assert.match(accountPage, /An email address is required to create your account/);
  assert.doesNotMatch(accountPage, /\/api\/seller\/phone-verification|phoneVerificationChallengeId|phoneVerificationToken/);
  assert.match(accountPage, /emailVerificationChallengeId,\s*emailVerificationToken/);
  assert.match(buyerSignupPage, /Verify your email \(required\)/);
  assert.doesNotMatch(buyerSignupPage, /phoneVerification|phoneChallenge|phoneCode|Send mobile code|Verify mobile/);
  assert.match(signupRoute, /Verify your email address before creating your account/);
  assert.doesNotMatch(signupRoute, /Phone OTP is mandatory for sellers|phoneVerificationChallengeId|phoneVerificationToken/);
  assert.match(signupRoute, /verified: true,/);
  assert.match(signupRoute, /emailVerificationRequired: false/);
  assert.match(signupRoute, /verificationTokenHash: emailVerificationTokenHash/);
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

test("successful signup shows a first-name personalized welcome with marketplace awareness", () => {
  assert.match(buyerSignupPage, /setRegistrationComplete\(true\)/);
  assert.match(buyerSignupPage, /Hello \{form\.firstName\.trim\(\) \|\| "there"\}, welcome to Kejetia Online Mall!/);
  assert.match(buyerSignupPage, /buy products, sell your items, and find exciting job opportunities/);
  assert.match(buyerSignupPage, /The CEO &amp; Management Team/);
  assert.match(buyerSignupPage, /Continue to Kejetia Online Mall/);
});
