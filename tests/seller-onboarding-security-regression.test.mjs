import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const onboard = read("../src/app/api/seller/onboard/route.ts");
const signup = read("../src/app/api/auth/signup/route.ts");
const products = read("../src/app/api/seller/products/route.ts");
const onboardingPage = read("../src/app/seller/onboarding/page.tsx");

test("seller onboarding requires a verified, unexpired, account-bound email OTP only", () => {
  const emailLookup = onboard.indexOf('collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").findOne({');
  assert.ok(emailLookup >= 0, "email verification challenge lookup must exist");
  const emailGuard = onboard.slice(emailLookup, onboard.indexOf("if (!verifiedEmailChallenge)", emailLookup));
  assert.match(emailGuard, /userId: user\._id/);
  assert.match(emailGuard, /email: user\.email\.toLowerCase\(\)/);
  assert.match(emailGuard, /verifiedAt: \{ \$type: "date" \}/);
  assert.match(emailGuard, /verificationTokenHash:/);
  assert.match(emailGuard, /expiresAt: \{ \$gt: new Date\(\) \}/);
  assert.match(onboard, /hashSellerEmailToken\(emailVerificationToken\)/);
  assert.doesNotMatch(onboard, /seller_phone_verification_challenges|hashSellerPhoneToken|phoneVerificationToken/);
});

test("seller onboarding accepts vendors from all 16 Ghana regions and keeps GPS optional", () => {
  const regions = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
  assert.match(onboard, /if \(!ageEligibilityConsent\)/);
  assert.match(onboard, /if \(age < 21\)/);
  assert.match(signup, /age < 21/);
  assert.match(onboard, /const gpsIsAbsent =/);
  assert.match(onboard, /if \(!gpsIsAbsent\)/);
  assert.match(signup, /body\.shopGps !== "null"/);
  assert.doesNotMatch(onboard, /isAllowedSellerTownCity|city === "accra"|city === "kumasi"/);
  assert.doesNotMatch(signup, /isAllowedSellerTownCity|city === "accra"|city === "kumasi"/);
  assert.doesNotMatch(onboard, /verifiedShopGps && normalizeRegionName\(region\) !== normalizeRegionName\(verifiedShopGps\.region\)/);
  assert.doesNotMatch(signup, /verifiedShopGps && normalizeSellerRegion\(sellerDetails\.region\) !== normalizeSellerRegion\(verifiedShopGps\.region\)/);
  for (const region of regions) {
    assert.ok(onboard.includes(`"${region}"`), `backend should allow ${region}`);
    assert.ok(signup.includes(`"${region}"`), `signup should allow ${region}`);
    assert.ok(onboardingPage.includes(`<option value="${region}">`), `registration selector should offer ${region}`);
  }
  assert.match(onboardingPage, /GPS verification is optional/);
  assert.match(onboardingPage, /any of Ghana’s 16 regions/);
  assert.doesNotMatch(onboardingPage, /Vendor shops must be in Accra or Kumasi/);
});

test("seller onboarding consumes the email OTP atomically with the application transaction", () => {
  const transaction = onboard.indexOf("await session.withTransaction(async () => {");
  const emailConsume = onboard.indexOf('collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").deleteOne({');
  assert.ok(transaction >= 0, "application persistence must use a transaction");
  assert.ok(emailConsume > transaction, "email OTP must be consumed inside the transaction");
  assert.match(onboard.slice(emailConsume, onboard.indexOf("const currentUser", emailConsume)), /expiresAt: \{ \$gt: submittedAt \}/);
  assert.doesNotMatch(onboard, /seller_phone_verification_challenges|SELLER_PHONE_VERIFICATION_CONFLICT/);
  assert.match(onboard, /SELLER_EMAIL_VERIFICATION_CONFLICT/);
});

test("vendor registration auto-approves accounts while keeping new listings in moderation", () => {
  const signupRoute = read("../src/app/api/auth/signup/route.ts");
  const confirmationEmail = read("../src/lib/seller-confirmation-email.ts");
  const completionPage = read("../src/app/seller/registration-complete/page.tsx");
  assert.match(onboard, /sellerStatus: "approved"/);
  assert.match(onboard, /status: "approved",\s*approvedAt: submittedAt,\s*approvalMethod: "automatic_registration"/);
  assert.match(onboard, /status: "approved", message: "Your vendor account is approved/);
  assert.match(signupRoute, /sellerStatus: wantsSeller \? "approved" : "not_seller"/);
  assert.match(signupRoute, /status: "approved",\s*approvedAt: now,\s*approvalMethod: "automatic_registration"/);
  assert.match(signupRoute, /status: "approved",\s*approvedAt: now,\s*approvalMethod: "automatic_registration"/);
  assert.match(confirmationEmail, /Account status: Approved\./);
  assert.match(completionPage, /data\.status !== "approved"/);
  assert.match(completionPage, /listing moderation/);
  assert.match(products, /status: "pending_review"/);
  assert.match(products, /Your listing has been submitted for review/);
});

test("pending, unapproved, and non-seller accounts cannot access or publish seller inventory", () => {
  const getStart = products.indexOf("export async function GET()");
  const postStart = products.indexOf("export async function POST(request: Request)");
  assert.ok(getStart >= 0 && postStart > getStart);
  const getHandler = products.slice(getStart, postStart);
  const postHandler = products.slice(postStart);
  assert.match(getHandler, /if \(!user \|\| user\.role !== "seller"\)/);
  assert.match(getHandler, /user\.sellerStatus !== "approved"/);
  assert.match(postHandler, /if \(!user \|\| user\.role !== "seller"\)/);
  assert.match(postHandler, /user\.sellerStatus !== "approved"/);
  assert.ok(
    postHandler.indexOf('user.sellerStatus !== "approved"') < postHandler.indexOf("readJsonObjectLimited(request"),
    "approval guard must run before request parsing or any inventory writes"
  );
  assert.ok(
    postHandler.indexOf('user.sellerStatus !== "approved"') < postHandler.indexOf("getDatabase()"),
    "approval guard must run before database access"
  );
  assert.match(postHandler, /Seller approval is required before publishing inventory/);
});


test("Ghana Card front upload uses AI to compare printed name and DOB before accepting the document", () => {
  const cardAi = read("../src/lib/seller-ghana-card-ai.ts");
  const documentUpload = read("../src/app/api/seller/business-documents/route.ts");
  const wizard = read("../src/app/seller/onboarding/page.tsx");
  assert.match(cardAi, /generativelanguage\.googleapis\.com\/v1beta\/models/);
  assert.match(cardAi, /GEMINI_API_KEY/);
  assert.match(cardAi, /responseMimeType: "application\/json"/);
  assert.match(cardAi, /dateOfBirthMatch: extractedDob === applicantDateOfBirth/);
  assert.match(cardAi, /doesPrintedNameMatchApplicant\(fullName, applicantFirstName, applicantSurname\)/);
  assert.match(signup, /verifyGhanaCardNameAndDob\(identityFiles\.ghanaCardFront/);
  assert.match(documentUpload, /verifyGhanaCardNameAndDob\(file, applicantFirstName, applicantSurname, applicantDateOfBirth\)/);
  assert.match(wizard, /I consent to Kejetia Online Mall using Google Gemini AI/);
  assert.match(wizard, /identityAiConsent/);
  // A card the automatic check cannot confirm goes to a person; it never blocks registration.
  assert.match(signup, /resolveGhanaCardCheck\(identityMatch\)/);
  assert.match(documentUpload, /resolveGhanaCardCheck\(match\)/);
  assert.match(signup, /ghanaCardManualReview: \{ reason: ghanaCardManualReviewReason/);
  assert.match(documentUpload, /ghanaCardManualReview: \{ reason: ghanaCardManualReviewReason/);
  assert.doesNotMatch(signup, /Your application has not been submitted/);
  assert.doesNotMatch(documentUpload, /Your card has not been accepted/);
  assert.match(cardAi, /GHANA_CARD_AI_UNAVAILABLE/);
  assert.match(cardAi, /GHANA_CARD_IMAGE_INVALID/);
  assert.match(wizard, /a person at Kejetia Online Mall will review it and my registration still goes ahead/);
  assert.match(wizard, /setMessage\(error instanceof Error \? error\.message/);
});


test("Ghana Card verification is bound to the account, current applicant details and exact card upload", () => {
  const documentUpload = read("../src/app/api/seller/business-documents/route.ts");
  const normalization = read("../src/lib/seller-ghana-card-normalization.ts");
  assert.match(normalization, /createGhanaCardApplicantDetailsFingerprint/);
  assert.match(signup, /cardFrontKey: identityDocumentKeys\.ghanaCardFrontKey/);
  assert.doesNotMatch(signup, /provider: "openai"/);
  assert.match(signup, /applicantDetailsFingerprint: createGhanaCardApplicantDetailsFingerprint/);
  assert.match(documentUpload, /cardFrontKey: key/);
  assert.match(documentUpload, /applicantDetailsFingerprint: ghanaCardApplicantDetailsFingerprint/);
  // An automatic match only counts for the exact card and applicant details on file;
  // anything else is flagged for a person instead of rejecting the application.
  assert.match(onboard, /currentAiCheck\.cardFrontKey === currentProfile\.ghanaCardFrontKey/);
  assert.match(onboard, /currentAiCheck\.applicantDetailsFingerprint === expectedCardFingerprint/);
  assert.match(onboard, /if \(!automaticMatchIsCurrent\)/);
  assert.match(onboard, /if \(!currentProfile\?\.ghanaCardFrontKey\) throw new Error\("SELLER_APPLICATION_IDENTITY_CONFLICT"\)/);
  assert.match(onboard, /SELLER_APPLICATION_IDENTITY_CONFLICT/);
});

test("shop-name indexes are migrated out of live requests and duplicate races have safe responses", () => {
  const storeHelper = read("../src/lib/seller-store-name.ts");
  const migration = read("../scripts/migrate-seller-store-name-index.mjs");
  const signupRoute = read("../src/app/api/auth/signup/route.ts");
  assert.match(signupRoute, /assertSellerStoreNameIndex\(db\)/);
  assert.match(onboard, /assertSellerStoreNameIndex\(db\)/);
  assert.doesNotMatch(storeHelper, /createIndex\(|bulkWrite\(|profiles\.find\(/);
  assert.match(migration, /DRY RUN ONLY: no documents or indexes were changed/);
  assert.match(migration, /--confirm-database/);
  assert.match(migration, /SELLER_STORE_NAME_MIGRATION_ALLOW_PRODUCTION/);
  assert.match(migration, /The connected database is the known production database and cannot be targeted as staging/);
  assert.match(migration, /SELLER_STORE_NAME_MIGRATION_PRODUCTION_DATABASE/);
  assert.match(signupRoute, /isSellerStoreNameDuplicateError\(error\)/);
  assert.match(signupRoute, /This shop name is already taken/);
  assert.match(onboard, /isSellerStoreNameDuplicateError\(error\)/);
  assert.match(onboard, /This application conflicts with an existing record/);
});

test("seller location access does not enable camera or microphone permissions", () => {
  const config = read("../next.config.ts");
  assert.match(config, /camera=\(\), microphone=\(\), geolocation=\(self\)/);
});


test("seller signup rate-limits requests and validates email OTP before external verification calls", () => {
  const rateLimit = signup.indexOf('const identifierAllowed = await consumeSignupAttempt(db, identifierKey, 3, now);');
  const ipLimit = signup.indexOf('consumeSignupAttempt(db, ipKey, 15, new Date())');
  const bodyRead = signup.indexOf("readRequestWithLimit(request, maxSignupBytes)");
  const emailProof = signup.indexOf('emailVerificationRecord = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").findOne({');
  const locationLookup = signup.indexOf("verifySignupShopGpsLocation(body.shopGps)");
  const cardAiLookup = signup.indexOf("verifyGhanaCardNameAndDob(identityFiles.ghanaCardFront");
  assert.ok(ipLimit >= 0 && bodyRead >= 0 && ipLimit < bodyRead, "trusted-IP limiting must happen before reading/parsing a potentially large request body");
  assert.ok(rateLimit >= 0 && rateLimit < locationLookup, "identifier limiting must run before seller location calls");
  assert.ok(rateLimit < cardAiLookup && ipLimit < cardAiLookup, "identifier and trusted-IP limits must run before Ghana Card AI calls");
  assert.ok(emailProof >= 0 && emailProof < cardAiLookup, "email OTP proof must be validated before Ghana Card AI is called");
  assert.ok(emailProof < locationLookup, "email OTP proof must be validated before reverse geocoding");
  assert.doesNotMatch(signup, /phoneVerificationChallengeId|phoneVerificationToken|seller_phone_verification_challenges/);
});

test("shop-name migration rejects extra partial-filter and index options", () => {
  const migration = read("../scripts/migrate-seller-store-name-index.mjs");
  assert.match(migration, /Object\.keys\(partial\)\.length === 1/);
  assert.match(migration, /Object\.keys\(nameFilter\)\.length === 1/);
  assert.match(migration, /index\.collation === undefined/);
  assert.match(migration, /index\.sparse !== true/);
});


test("vendor registration copy matches automatic approval and email-only OTP", () => {
  const faq = read("../src/app/faq/page.tsx");
  const registrationDocs = read("../docs/SELLER_REGISTRATION_FLOW.md");
  assert.match(onboardingPage, /Confirm your email address with a one-time code/);
  assert.match(onboardingPage, /phone OTP is not required during registration/);
  assert.match(onboardingPage, /Where did you hear about Kejetia Online Mall\? <strong>Required<\/strong>/);
  assert.match(onboardingPage, /if \(!form\.referralSource\)/);
  assert.doesNotMatch(onboardingPage, /Confirm your email address and Ghana phone number with one-time passwords/);
  assert.match(faq, /vendor account is approved automatically when the required registration and eligibility checks succeed/);
  assert.match(registrationDocs, /the vendor account is automatically approved/);
  assert.doesNotMatch(registrationDocs, /average review time of five business days|pending-review status|Super Admin approval remains required before product publishing/);
});
