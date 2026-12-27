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

test("seller registration does not repeat the global header logo", () => {
  assert.doesNotMatch(wizard, /className="seller-brand-lockup"/);
  assert.ok(!wizard.includes('src="/icon-192.png"'));
  assert.match(wizard, /Sell with your Kejetia account/);
});

test("personal selling uses a one-screen optional shop setup without payout or KYC requirements", () => {
  assert.doesNotMatch(wizard, /const STEPS = \[|const stepPercent =/);
  assert.match(wizard, /Sell with your Kejetia account/);
  assert.match(wizard, /Post without a shop/);
  assert.match(wizard, /Set up a shop \(optional\)/);
  assert.match(wizard, /Use one phone number for both calls and WhatsApp/);
  assert.match(wizard, /checked=\{whatsappSameAsPhone\}/);
  assert.match(wizard, /fetch\(\"\/api\/seller\/activate\"/);
  assert.match(wizard, /GHANA_REGIONS/);
  assert.match(wizard, /No bank or MoMo payout details, Ghana Card, identity documents or training are required here/);
  assert.doesNotMatch(wizard, /payoutMethod|ghanaCardNumber|passportPhoto|identityVerificationStatus|trainingCourse|sessionStorage|localStorage/);
  assert.ok(wizard.includes('className={mode === "personal" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"}'));
  assert.ok(wizard.includes('className={mode === "shop" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"}'));
  assert.match(sellerPage, /canManageListings/);
  assert.match(sellerPage, /Optional identity verification/);
  assert.match(sellerPage, /identityVerificationStatus === "pending_review"/);
  assert.match(businessDocuments, /identityVerificationStatus: "pending_review"/);
});
test("seller entry uses the shared Kejetia account page and keeps the optional selling setup separate", () => {
  assert.ok(authPage.includes('redirect("/seller/onboarding")'));
  assert.match(accountPage, /Create an account to shop and manage orders/);
  assert.match(accountPage, /continueToSeller/);
  assert.ok(accountPage.includes('router.push(data.user?.role === "seller" ? "/seller" : "/sell")'));
  assert.ok(wizard.includes('fetch("/api/seller/onboard"'));
  assert.ok(wizard.includes('fetch("/api/seller/activate"'));
});

test("account registration keeps Ghana phone validation and email OTP policy without onboarding OTP controls", () => {
  assert.ok(signup.includes("normalizeGhanaMobilePhone(submittedPhone)"));
  assert.ok(signup.toLowerCase().includes("exact format +233xxxxxxxxx"));
  assert.doesNotMatch(wizard, /phoneVerificationChallengeId|phoneVerificationToken|SMS verification code|Send SMS verification code|requestEmailCode|verifyEmailCode|emailVerificationToken/);
  assert.doesNotMatch(signup, /phoneVerificationChallengeId|phoneVerificationToken|seller_phone_verification_challenges|hashSellerPhoneToken/);
  assert.match(signup, /emailVerificationChallengeId/);
  assert.match(signup, /emailVerificationToken/);
  assert.match(signup, /Password must include an uppercase letter, a lowercase letter, a number and a special character/i);
  assert.match(signup, /seller_email_verification_challenges/);
  assert.match(onboard, /age < 21/);
  assert.match(onboard, /verifyShopGpsLocation/);
  assert.doesNotMatch(onboard, /phoneVerificationChallengeId|phoneVerificationToken|seller_phone_verification_challenges/);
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

test("legacy seller confirmation email remains clear about listing moderation", () => {
  assert.match(confirmationPage, /Your shop has been successfully created/);
  assert.match(confirmationPage, /Your Vendor Centre is ready/);
  assert.match(confirmationPage, /listing moderation/);
  assert.match(confirmationEmail, /Your vendor account has been created successfully/);
  assert.match(confirmationEmail, /Account status: Approved/);
  assert.match(confirmationEmail, /Each new listing is reviewed separately/);
  assert.match(confirmationEmail, /never share your password or OTP with anyone/);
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

test("optional selling setup does not store personal account secrets in browser storage", () => {
  assert.doesNotMatch(wizard, /sessionStorage|localStorage|safeDraftFromForm|password|ghanaCardNumber|payoutMethod/);
  assert.match(wizard, /Post without a shop/);
  assert.ok(wizard.includes("Set up a shop (optional)"));
});

test("email verification return target is a whitelisted same-origin seller or account destination", () => {
  assert.match(verifyEmail, /requestedReturnTo === "\/seller\/register\?continue=seller"/);
  assert.match(verifyEmail, /requestedReturnTo === "\/seller"/);
  assert.match(verifyEmail, /window\.location\.assign\(returnTo\)/);
});
test("optional shop choice cards are compact, accessible and high contrast", () => {
  const optionalShopStyles = read("../src/app/seller-registration-responsive.css");
  assert.ok(wizard.includes('className={mode === "personal" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"}'));
  assert.ok(wizard.includes('className={mode === "shop" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"}'));
  assert.ok(optionalShopStyles.includes(".seller-onboarding-choice"));
  assert.ok(optionalShopStyles.includes(".seller-onboarding-choice"));
  assert.ok(!wizard.includes("const STEPS = ["));
});

test("all registration and recovery flows share one accessible vivid orange accent", () => {
  assert.match(registrationStyles, /\.account-auth-wallpaper \.account-card \.button-primary[\s\S]*?background: var\(--brand-orange-contrast\) !important/);
  assert.match(registrationStyles, /accent-color: var\(--brand-orange-contrast\) !important/);
  assert.match(registrationStyles, /\.seller-progress-track > span[\s\S]*?background: var\(--brand-orange-contrast\) !important/);
  assert.match(advertiserSignupPage, /accent-color:var\(--brand-orange-contrast\)/);
  assert.match(confirmationPage, /fontWeight:\s*800,\s*color:\s*"#202124"/);
  assert.match(confirmationPage, /background: "#FFF4ED"/);
});
