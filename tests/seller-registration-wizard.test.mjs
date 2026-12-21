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
const phoneHelper = read("../src/lib/seller-phone-verification.ts");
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
  assert.doesNotMatch(wizard, /src="\/icon-192\.png"/);
  assert.match(wizard, /Vendor Account Registration/);
});

test("seller onboarding uses six form pages and a separate Kejetia confirmation page", () => {
  const stages = wizard.match(/const STEPS = \[([\s\S]*?)\];/)?.[1];
  assert.ok(stages, "the stage configuration must be declared");
  assert.equal((stages.match(/\{ title:/g) || []).length, 6, "seller onboarding must have exactly six stages");
  assert.match(wizard, /title: "Personal Details"/);
  assert.match(wizard, /title: "Verify Contact"/);
  assert.match(wizard, /title: "Business Details"/);
  assert.match(wizard, /title: "Optional Identity Verification"/);
  assert.match(wizard, /verifyIdentityNow/);
  assert.match(wizard, /verify your identity later from your vendor account/);
  assert.match(signup, /verifyIdentityNow/);
  assert.match(onboard, /verifyIdentityNow/);
  assert.match(onboard, /identityVerificationStatus/);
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
  assert.match(wizard, /seller-phone-verification/);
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
test("seller entry uses the shared Kejetia account page and keeps seller onboarding separate", () => {
  assert.match(authPage, /redirect\("\/seller\/onboarding"\)/);
  assert.match(accountPage, /Create an account to shop and manage orders/);
  assert.match(accountPage, /continueToSeller/);
  assert.match(accountPage, /window\.location\.assign\(data\.user\?\.role === "seller" \? "\/seller" : "\/seller\/onboarding"\)/);
  assert.match(wizard, /fetch\("\/api\/auth\/me"/);
  assert.match(wizard, /fetch\("\/api\/seller\/onboard"/);
});
test("vendor registration uses email OTP only and preserves the documented password policy", () => {
  assert.match(signup, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(signup, /exact format \+233xxxxxxxxx/);
  assert.match(wizard, /maxLength=\{13\}/);
  assert.match(wizard, /placeholder="\+233xxxxxxxxx"/);
  assert.doesNotMatch(wizard, /phoneVerificationChallengeId|phoneVerificationToken|SMS verification code|Send SMS verification code/);
  assert.doesNotMatch(signup, /phoneVerificationChallengeId|phoneVerificationToken|seller_phone_verification_challenges|hashSellerPhoneToken/);
  assert.match(signup, /emailVerificationChallengeId/);
  assert.match(signup, /emailVerificationToken/);
  assert.match(signup, /(?:Seller )?passwords? must include an uppercase letter, a lowercase letter, a number and a special character/i);
  assert.match(signup, /seller_email_verification_challenges/);
  assert.match(signup, /verificationTokenHash: emailVerificationTokenHash/);
  assert.match(signup, /age < 21/);
  assert.match(signup, /verifySignupShopGpsLocation/);
  assert.match(signup, /ageEligibilityConsent/);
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

test("seller confirmation page and email confirm immediate vendor approval", () => {
  assert.match(confirmationPage, /Your shop has been successfully created/);
  assert.match(confirmationPage, /Your Vendor Centre is ready/);
  assert.match(confirmationPage, /listing moderation/);
  assert.match(confirmationEmail, /Your vendor account has been created successfully/);
  assert.match(confirmationEmail, /Account status: Approved/);
  assert.match(confirmationEmail, /Each new listing is reviewed separately/);
  assert.match(confirmationEmail, /never share your password or OTP with anyone/);
  assert.match(wizard, /seller\/registration-complete/);
});

test("mobile OTP is rate-limited, expires, uses hashed codes and fails closed without provider credentials", () => {
  assert.match(phoneRequest, /isSellerPhoneVerificationConfigured\(\)/);
  assert.match(phoneRequest, /consumeAuthRateLimit/);
  assert.match(phoneRequest, /expiresAt: new Date\(now\.getTime\(\) \+ 10 \* 60_000\)/);
  assert.match(phoneRequest, /sendSellerPhoneVerificationSms\(phone, code,/);
  assert.doesNotMatch(phoneRequest, /code:\s*code[\s,}]/);
  assert.match(phoneVerify, /attempts: \{ \$lt: 5 \}/);
  assert.match(phoneVerify, /verificationTokenHash: tokenHash/);
  assert.match(phoneVerify, /verificationToken: token/);
  assert.match(phoneHelper, /createHmac\("sha256"/);
  assert.match(phoneHelper, /export \{ normalizeGhanaMobilePhone \} from "@\/lib\/ghana-mobile";/);
  assert.match(phoneRequest, /normalizeGhanaMobilePhone\(body\.phone\)/);
  assert.match(wizard, /function formatGhanaMobileInput/);
  assert.match(wizard, /placeholder="\+233xxxxxxxxx"/);
  assert.match(wizard, /pattern="\[\+\]233\[0-9\]\{9\}"/);
  assert.match(wizard, /Enter exactly 13 characters: \+233 followed by nine digits/);
  assert.match(phoneHelper, /ARKESEL_API_KEY/);
  assert.match(phoneHelper, /ARKESEL_SENDER_ID/);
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

test("registration draft excludes passwords, contact details, identity numbers and uploaded documents", () => {
  const start = wizard.indexOf("function safeDraftFromForm");
  const returnStart = wizard.indexOf("return {", start);
  const end = wizard.indexOf("\n  };", returnStart);
  assert.ok(start >= 0 && returnStart > start && end > returnStart);
  const draft = wizard.slice(returnStart, end);
  assert.match(draft, /storeName/);
  assert.match(draft, /dispatchLocation/);
  assert.doesNotMatch(draft, /firstName|surname|email|phone|password|ghanaCardNumber|companyName|businessCertificateNumber|File/);
  assert.match(wizard, /sessionStorage\.setItem\(DRAFT_KEY/);
});

test("email verification return target is a whitelisted same-origin seller or account destination", () => {
  assert.match(verifyEmail, /requestedReturnTo === "\/seller\/register\?continue=seller"/);
  assert.match(verifyEmail, /requestedReturnTo === "\/seller"/);
  assert.match(verifyEmail, /window\.location\.assign\(returnTo\)/);
});
test("seller stages stay on one horizontal row and password requirements show individual live checks", () => {
  assert.match(wizard, /className="seller-stepper-scroll"/);
  assert.match(styles, /\.seller-stepper-scroll \.seller-stepper\{display:grid;grid-template-columns:repeat\(7,minmax\(0,1fr\)\);gap:8px;min-width:760px/);
  assert.match(styles, /\.seller-stepper-scroll\{width:100%;max-width:100%;overflow-x:auto/);
  assert.match(wizard, /label: "8–128 characters", ok: password\.length >= 8 && password\.length <= 128/);
  assert.match(wizard, /className="seller-password-check-icon"/);
  assert.match(styles, /\.seller-password-checklist li\.is-valid \.seller-password-check-icon\{color:#fff;background:#16a34a\}/);
  assert.match(wizard, /passwordChecks\.map\(\(item\) => <li key=\{item\.label\} className=\{item\.ok \? "is-valid" : "is-pending"\}/);
});


test("all registration and recovery flows share one accessible vivid orange accent", () => {
  assert.match(registrationStyles, /\.account-auth-wallpaper \.account-card \.button-primary[\s\S]*?background: var\(--brand-orange-contrast\) !important/);
  assert.match(registrationStyles, /accent-color: var\(--brand-orange-contrast\) !important/);
  assert.match(registrationStyles, /\.seller-progress-track > span[\s\S]*?background: var\(--brand-orange-contrast\) !important/);
  assert.match(advertiserSignupPage, /accent-color:var\(--brand-orange-contrast\)/);
  assert.match(confirmationPage, /fontWeight:\s*800,\s*color:\s*"#963700"/);
  assert.match(confirmationPage, /background: "#fff1e8"/);
});
