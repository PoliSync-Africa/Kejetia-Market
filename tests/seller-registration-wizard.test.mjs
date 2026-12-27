import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const wizard = read("../src/app/seller/onboarding/page.tsx");
const sellerPage = read("../src/app/seller/page.tsx");
const businessDocuments = read("../src/app/api/seller/business-documents/route.ts");
const styles = read("../src/app/globals.css");
const registrationStyles = read("../src/app/pro-storefront.css");
const advertiserSignupPage = read("../src/app/advertiser/signup/page.tsx");
const authPage = read("../src/app/seller/register/page.tsx");
const accountPage = read("../src/app/account/page.tsx");
const signupPage = read("../src/app/signup/page.tsx");
const advertiserSignup = read("../src/app/advertiser/signup/page.tsx");
const forgotPasswordPage = read("../src/app/forgot-password/page.tsx");
const resetPasswordPage = read("../src/app/reset-password/page.tsx");
const mfaPage = read("../src/app/account/mfa/page.tsx");
const superAdminLoginPage = read("../src/app/super-admin/login/page.tsx");

const signup = read("../src/app/api/auth/signup/route.ts");
const onboard = read("../src/app/api/seller/onboard/route.ts");
const phoneRequest = read("../src/app/api/seller/phone-verification/request/route.ts");
const phoneVerify = read("../src/app/api/seller/phone-verification/verify/route.ts");
const emailRequest = read("../src/app/api/seller/email-verification/request/route.ts");
const emailVerify = read("../src/app/api/seller/email-verification/verify/route.ts");
const emailHelper = read("../src/lib/seller-email-verification.ts");
const confirmationPage = read("../src/app/seller/registration-complete/page.tsx");
const confirmationEmail = read("../src/lib/seller-confirmation-email.ts");
const reviewApi = read("../src/app/api/super-admin/seller-applications/route.ts");
const reviewUi = read("../src/components/SellerApplicationReview.tsx");
const verifyEmail = read("../src/app/verify-email/page.tsx");

test("registration pages do not render a standalone authentication logo", () => {
  for (const [name, source] of [
    ["account sign-in", accountPage],
    ["buyer sign-up", signupPage],
    ["seller onboarding", wizard],
    ["advertiser sign-up", advertiserSignup],
    ["password recovery", forgotPasswordPage],
    ["password reset", resetPasswordPage],
    ["multi-factor authentication", mfaPage],
    ["Super Admin sign-in", superAdminLoginPage],
  ]) {
    assert.doesNotMatch(source, /className="kejetia-auth-brand"/, `${name} must not render a standalone logo`);
  }
});

test("legacy seller registration route does not render a duplicate header and redirects to Sell", () => {
  assert.match(wizard, /redirect\\("\\/sell"\\)/);
  const sell = read("../src/app/sell/page.tsx");
  assert.match(sell, /Kejetia Online Mall/);
  assert.doesNotMatch(sell, /seller-brand-lockup|icon-192\\.png/);
});
test("one-account Sell page replaces the retired multi-step vendor wizard", () => {
  const sell = read("../src/app/sell/page.tsx");
  const listingApi = read("../src/app/api/listings/route.ts");
  assert.match(wizard, /redirect\\("\\/sell"\\)/);
  assert.match(sell, /Post an ad/);
  assert.match(sell, /Set up a shop \\(optional\\)/);
  assert.match(sell, /Use my shop profile on this listing/);
  assert.match(sell, /Your listings/);
  assert.match(listingApi, /status: "pending_review"/);
  assert.match(listingApi, /ageConfirmed/);
});
test("seller entry uses the shared account and routes members to the one-screen Sell flow", () => {
  const sell = read("../src/app/sell/page.tsx");
  assert.match(authPage, /redirect\\("\\/sell"\\)/);
  assert.match(accountPage, /continueToSeller/);
  assert.match(accountPage, /router\\.push\\(data\\.user\\?\\.role === "seller" \\? "\\/seller" : "\\/sell"\\)/);
  assert.match(wizard, /redirect\\("\\/sell"\\)/);
  assert.match(sell, /fetch\\("\\/api\\/auth\\/me"/);
  assert.match(sell, /fetch\\("\\/api\\/listings"/);
});
test("shared account registration uses email OTP and Sell relies on the authenticated account", () => {
  const sell = read("../src/app/sell/page.tsx");
  assert.match(signup, /emailVerificationChallengeId/);
  assert.match(signup, /emailVerificationToken/);
  assert.doesNotMatch(signup, /phoneVerificationChallengeId|phoneVerificationToken/);
  assert.match(sell, /fetch\\("\\/api\\/auth\\/me"/);
  assert.doesNotMatch(sell, /phoneVerificationChallengeId|phoneVerificationToken|SMS verification code/);
});
test("individual and company applications are validated and persist dispatch/referral details", () => {
  assert.match(signup, /OWNERSHIP_TYPES/);
  assert.match(signup, /ownershipType === "company"/);
  assert.match(signup, /business certificate number is optional/);
  assert.match(onboard, /business certificate number is optional/);
  assert.match(signup, /dispatchLocation/);
  assert.match(signup, /referralSource/);
  assert.match(signup, /businessDocumentFiles\.length === 0/);
});

test("email OTP is rate-limited, expires, uses hashed single-use tokens and checks duplicate email", () => {
  assert.match(emailRequest, /isSellerEmailVerificationConfigured\(\)/);
  assert.match(emailRequest, /consumeAuthRateLimit/);
  assert.match(emailRequest, /seller_email_verification_challenges/);
  assert.match(emailRequest, /already registered/);
  assert.match(emailRequest, /hashSellerEmailCode/);
  assert.match(emailVerify, /attempts: \{ \$lt: 5 \}/);
  assert.match(emailVerify, /hashSellerEmailToken/);
  assert.match(emailVerify, /verificationToken: token/);
  assert.match(emailHelper, /kejetia:seller-email-code:v1:/);
  assert.match(emailHelper, /kejetia:seller-email-token:v1:/);
});

test("personal listing submission confirms moderation rather than vendor approval", () => {
  const sell = read("../src/app/sell/page.tsx");
  const listingApi = read("../src/app/api/listings/route.ts");
  assert.match(sell, /Listing submitted for review/);
  assert.match(sell, /It will appear publicly after approval/);
  assert.match(listingApi, /status: "pending_review"/);
  assert.doesNotMatch(sell, /Your shop has been successfully created|Vendor Centre is ready/);
});
test("legacy seller phone OTP endpoints are retired and cannot be used during registration", () => {
  assert.match(phoneRequest, /status:\s*410/);
  assert.match(phoneRequest, /Phone OTP is not available through registration/);
  assert.match(phoneVerify, /status:\s*410/);
  assert.match(phoneVerify, /Phone OTP is not available through registration/);
});

test("seller application writes and email challenge consumption are atomic", () => {
  const transactionStart = onboard.indexOf("await session.withTransaction(async () => {");
  const profileWrite = onboard.indexOf("const profileUpdate = await db.collection(\"seller_profiles\").updateOne(");
  const userWrite = onboard.indexOf("const userUpdate = await db.collection(\"users\").updateOne(");
  const clientStart = onboard.indexOf("const client = await getMongoClient();");
  const emailConsume = onboard.indexOf("emailChallenge = await db.collection<SellerEmailVerificationChallenge>(\"seller_email_verification_challenges\").deleteOne(");
  assert.ok(clientStart >= 0 && transactionStart > clientStart);
  assert.ok(profileWrite > transactionStart, "profile mutation must be inside the transaction");
  assert.ok(userWrite > transactionStart, "user status transition must be inside the transaction");
  assert.ok(emailConsume > transactionStart, "email OTP must be consumed inside the transaction");
  assert.doesNotMatch(onboard, /seller_phone_verification_challenges|SELLER_PHONE_VERIFICATION_CONFLICT/);
  assert.match(onboard, /SELLER_APPLICATION_ACCOUNT_CONFLICT/);
  assert.match(onboard, /SELLER_APPLICATION_PROFILE_CONFLICT/);
});

test("seller approval is blocked until email and applicable company document checks pass", () => {
  assert.match(reviewApi, /email_not_verified/);
  assert.match(reviewApi, /isEligibleSellerAge/);
  assert.match(reviewApi, /age_not_eligible/);
  assert.match(reviewApi, /pendingSeller\.emailVerifiedAt \|\| pendingSeller\.verified === true/);
  assert.doesNotMatch(reviewApi, /phone_not_verified/);
  assert.match(reviewApi, /company_document_missing/);
  assert.match(reviewUi, /details\.emailVerified/);
  assert.doesNotMatch(reviewUi, /details\.phoneVerified|mobile verification/);
  assert.match(reviewUi, /details\.ownershipType === "company" && details\.businessDocumentCount === 0/);
});

test("one-screen Sell flow does not persist sensitive registration drafts in browser storage", () => {
  const sell = read("../src/app/sell/page.tsx");
  assert.doesNotMatch(sell, /sessionStorage|localStorage|safeDraftFromForm/);
  assert.match(sell, /useState<Draft>/);
  assert.match(sell, /fetch\\("\\/api\\/listings"/);
});
test("email verification return target is a whitelisted same-origin seller or account destination", () => {
  assert.match(verifyEmail, /requestedReturnTo === "\/seller\/register\?continue=seller"/);
  assert.match(verifyEmail, /requestedReturnTo === "\/seller"/);
  assert.match(verifyEmail, /window\.location\.assign\(returnTo\)/);
});
test("one-screen Sell flow does not show obsolete wizard stages or password collection", () => {
  const sell = read("../src/app/sell/page.tsx");
  assert.doesNotMatch(sell, /seller-stepper-scroll|seller-stepper|passwordChecks|showConfirmPassword/);
  assert.match(sell, /Post an ad/);
  assert.match(sell, /Call number/);
  assert.match(sell, /Submit listing for review/);
});
test("all registration and recovery flows share one accessible vivid orange accent", () => {
  assert.match(registrationStyles, /\.account-auth-wallpaper \.account-card \.button-primary[\s\S]*?background: var\(--brand-orange-contrast\) !important/);
  assert.match(registrationStyles, /accent-color: var\(--brand-orange-contrast\) !important/);
  assert.match(registrationStyles, /\.seller-progress-track > span[\s\S]*?background: var\(--brand-orange-contrast\) !important/);
  assert.match(advertiserSignupPage, /accent-color:var\(--brand-orange-contrast\)/);
  assert.match(confirmationPage, /fontWeight:\s*800,\s*color:\s*"#202124"/);
  assert.match(confirmationPage, /background: "#FFF4ED"/);
});
