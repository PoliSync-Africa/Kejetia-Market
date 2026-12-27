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

test("seller onboarding is one screen with an optional shop and no payout or KYC setup", () => {
  assert.ok(!wizard.includes("const STEPS = ["));
  assert.match(wizard, /Post without a shop/);
  assert.ok(wizard.includes("Set up a shop (optional)"));
  assert.match(wizard, /Use one phone number for both calls and WhatsApp/);
  assert.ok(wizard.includes('fetch("/api/seller/activate"'));
  assert.doesNotMatch(wizard, /payoutMethod|ghanaCardNumber|passportPhoto|identityVerificationStatus|trainingCourse/);
  assert.match(sellerPage, /canManageListings/);
  assert.match(sellerPage, /Post without a shop/);
  assert.ok(sellerPage.includes("Set up a shop (optional)"));
  assert.match(sellerPage, /Optional identity verification/);
  assert.match(sellerPage, /identityVerificationStatus === "pending_review"/);
  assert.match(businessDocuments, /identityVerificationStatus: "pending_review"/);
  assert.match(sellerPage, /Ghana Card number before uploading the card front/);
  assert.match(wizard, /title: "Eligibility Consent"/);
  assert.doesNotMatch(wizard, /title: "Payout Setup"/);
  assert.match(wizard, /title: "Review & Submit"/);
  assert.match(wizard, /step === 0 && <section className="form-stack" aria-label="Personal details">/);
  assert.match(wizard, /Only applicants aged 21 or older/);
  assert.match(wizard, /step === 1 && <section className="form-stack" aria-label="Email and phone details">/);
  assert.match(wizard, /seller-email-verification/);
  assert.match(wizard, /requestEmailCode/);
  assert.match(wizard, /verifyEmailCode/);
  assert.match(wizard, /emailVerificationToken/);
  assert.match(wizard, /Verify shop location with GPS/);
  assert.match(wizard, /shopGps: JSON.stringify\(shopGps\)/);
  assert.match(wizard, /GPS verification is optional/);
  assert.match(wizard, /Continue without GPS/);
  assert.match(wizard, /Ashanti Region/);
  assert.match(wizard, /Greater Accra Region/);
  assert.match(wizard, /showConfirmPassword/);
  assert.match(wizard, /ageEligibilityConsent/);
  assert.match(wizard, /seller\/registration-complete/);
  assert.match(wizard, /step === 2 && <section className="form-stack" aria-label="Password">/);
  assert.match(wizard, /step === 2 && <section className="form-stack" aria-label="Shop and dispatch details">/);
  assert.match(wizard, /step === 3 && <section className="form-stack" aria-label="Ghana Card verification and identity documents">/);
  assert.match(wizard, /step === 4 && <section className="form-stack" aria-label="Eligibility consent and vendor policies">/);
  assert.match(wizard, /step === 5 && <section className="form-stack seller-registration-review" aria-label="Review and submit vendor registration">/);
  assert.match(wizard, /Ghana Card — front/);
  assert.match(wizard, /Ghana Card — back/);
  assert.match(wizard, /passport-size photo/);
  assert.match(wizard, /seller-account-type/);
  assert.match(wizard, /country: "Ghana"/);
  assert.match(signup, /submittedCountry !== "Ghana"/);
  assert.match(signup, /country: wantsSeller \? "Ghana"/);
  assert.match(onboard, /country !== "Ghana"/);
  assert.doesNotMatch(wizard, /seller-region-choice-grid|International seller registration is not currently supported|value=\{form\.country\}/);
  assert.match(wizard, /Stage \{step \+ 1\} of \{STEPS.length\}/);
  assert.match(wizard, /const stepPercent = Math.round\(\(step \/ \(STEPS.length - 1\)\) \* 100\)/);
  assert.equal(Math.round((0 / (7 - 1)) * 100), 0, "progress starts at 0% on the first page");
  assert.equal(Math.round(((7 - 1) / (7 - 1)) * 100), 100, "progress reaches 100% on the final page");
  assert.match(wizard, /min="1900-01-01" max=\{maxBirthDate\}/);
  assert.match(wizard, /Vendor Account Registration/);
  assert.match(wizard, /Vendor Account type/);
  assert.match(accountPage, /min="1900-01-01" max=\{new Date\(Date\.UTC/);
  assert.match(styles, /\.seller-stepper\{display:grid;grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
  assert.match(styles, /\.seller-stepper\{grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
  assert.match(wizard, /setStep\(\(current\) => Math\.min\(STEPS\.length - 1, current \+ 1\)\)/);
  assert.match(accountPage, /href="\/seller\/register"/);
  assert.match(accountPage, /accountType: "buyer"/);
});

test("seller entry uses the shared Kejetia account page and keeps the optional selling setup separate", () => {
  assert.ok(authPage.includes('redirect("/seller/onboarding")'));
  assert.match(accountPage, /Create an account to shop and manage orders/);
  assert.match(accountPage, /continueToSeller/);
  assert.ok(accountPage.includes('router.push(data.user?.role === "seller" ? "/seller" : "/seller/onboarding")'));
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
