import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const wizard = read("../src/app/seller/onboarding/page.tsx");
const authPage = read("../src/app/seller/register/page.tsx");
const accountPage = read("../src/app/account/page.tsx");
const signup = read("../src/app/api/auth/signup/route.ts");
const onboard = read("../src/app/api/seller/onboard/route.ts");
const phoneRequest = read("../src/app/api/seller/phone-verification/request/route.ts");
const phoneVerify = read("../src/app/api/seller/phone-verification/verify/route.ts");
const phoneHelper = read("../src/lib/seller-phone-verification.ts");
const reviewApi = read("../src/app/api/super-admin/seller-applications/route.ts");
const reviewUi = read("../src/components/SellerApplicationReview.tsx");
const verifyEmail = read("../src/app/verify-email/page.tsx");

test("seller registration is a five-step flow separate from buyer signup", () => {
  assert.match(wizard, /const STEPS = \[/);
  assert.match(wizard, /Country & account type/);
  assert.match(wizard, /Personal information/);
  assert.match(wizard, /Password & mobile verification/);
  assert.match(wizard, /Shop & dispatch details/);
  assert.match(wizard, /KYC documents & agreements/);
  assert.match(accountPage, /href="\/seller\/register"/);
  assert.match(accountPage, /accountType: "buyer"/);
});

test("seller sign-up and sign-in interface is separate from shop requirements", () => {
  assert.match(authPage, /Sign in to continue/);
  assert.match(authPage, /Create account/);
  assert.match(authPage, /Your shop details and seller verification come in the next step|shop details and seller verification come in the next step/);
  assert.match(authPage, /accountType: "buyer"/);
  assert.doesNotMatch(authPage, /Ghana Card number|GhanaPostGPS|Passport-size photo|businessDocuments/);
  assert.match(wizard, /fetch\("\/api\/auth\/me"/);
  assert.match(wizard, /fetch\("\/api\/seller\/onboard"/);
  assert.match(authPage, /fetch\("\/api\/auth\/me"/);
  assert.match(authPage, /existing sign-in—including a Google-authenticated buyer session/i);
  assert.match(authPage, /window\.location\.assign\("\/seller\/onboarding"\)/);
});

test("seller signup enforces Ghana phone OTP and the documented password policy server-side", () => {
  assert.match(signup, /normalizeGhanaMobilePhone\(body\.phone\)/);
  assert.match(signup, /phoneVerificationChallengeId/);
  assert.match(signup, /phoneVerificationToken/);
  assert.match(signup, /Seller passwords must include an uppercase letter, a lowercase letter, a number and a special character/);
  assert.match(signup, /seller_phone_verification_challenges/);
  assert.match(signup, /verificationTokenHash: tokenHash/);
});

test("individual and company applications are validated and persist dispatch/referral details", () => {
  assert.match(signup, /OWNERSHIP_TYPES/);
  assert.match(signup, /ownershipType === "company"/);
  assert.match(signup, /registered company name and business registration \/ certificate number/);
  assert.match(signup, /dispatchLocation/);
  assert.match(signup, /referralSource/);
  assert.match(signup, /businessDocumentFiles\.length === 0/);
});

test("mobile OTP is rate-limited, expires, uses hashed codes and fails closed without provider credentials", () => {
  assert.match(phoneRequest, /isSellerPhoneVerificationConfigured\(\)/);
  assert.match(phoneRequest, /consumeAuthRateLimit/);
  assert.match(phoneRequest, /expiresAt: new Date\(now\.getTime\(\) \+ 10 \* 60_000\)/);
  assert.match(phoneRequest, /sendSellerPhoneVerificationSms\(phone, code\)/);
  assert.doesNotMatch(phoneRequest, /code:\s*code[\s,}]/);
  assert.match(phoneVerify, /attempts: \{ \$lt: 5 \}/);
  assert.match(phoneVerify, /verificationTokenHash: tokenHash/);
  assert.match(phoneVerify, /verificationToken: token/);
  assert.match(phoneHelper, /createHmac\("sha256"/);
  assert.match(phoneHelper, /ARKESEL_API_KEY/);
  assert.match(phoneHelper, /ARKESEL_SENDER_ID/);
});

test("seller application writes are inside one transaction and phone challenge is consumed atomically", () => {
  const transactionStart = onboard.indexOf("await session.withTransaction(async () => {");
  const profileWrite = onboard.indexOf("const profileUpdate = await db.collection(\"seller_profiles\").updateOne(");
  const userWrite = onboard.indexOf("const userUpdate = await db.collection(\"users\").updateOne(");
  const clientStart = onboard.indexOf("const client = await getMongoClient();");
  assert.ok(clientStart >= 0 && transactionStart > clientStart);
  assert.ok(profileWrite > transactionStart, "profile mutation must be inside the transaction");
  assert.ok(userWrite > transactionStart, "user status transition must be inside the transaction");
  assert.match(onboard, /phoneChallenge = await db\.collection(?:<SellerPhoneVerificationChallenge>)?\("seller_phone_verification_challenges"\)\.deleteOne/);
  assert.match(onboard, /SELLER_APPLICATION_ACCOUNT_CONFLICT/);
  assert.match(onboard, /SELLER_APPLICATION_PROFILE_CONFLICT/);
});

test("seller approval is blocked until email, mobile and applicable company document are verified", () => {
  assert.match(reviewApi, /email_not_verified/);
  assert.match(reviewApi, /pendingSeller\.emailVerifiedAt \|\| pendingSeller\.verified === true/);
  assert.match(reviewApi, /phone_not_verified/);
  assert.match(reviewApi, /company_document_missing/);
  assert.match(reviewUi, /details\.emailVerified/);
  assert.match(reviewUi, /details\.phoneVerified/);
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
