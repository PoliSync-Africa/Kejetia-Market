import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const buyerSignup = read("../src/app/signup/page.tsx");
const account = read("../src/app/account/page.tsx");
const home = read("../src/app/HomePageClient.tsx");
const switcher = read("../src/components/AccountProfileSwitcher.tsx");
const sellerOnboarding = read("../src/app/seller/onboarding/page.tsx");
const signupApi = read("../src/app/api/auth/signup/route.ts");
const storefrontCss = read("../src/app/pro-storefront.css");
const settingsPage = read("../src/app/settings/page.tsx");
const phoneRequestApi = read("../src/app/api/seller/phone-verification/request/route.ts");
const phoneVerifyApi = read("../src/app/api/seller/phone-verification/verify/route.ts");

test("buyer signup is a dedicated buyer-only page, separate from sign-in and seller onboarding", () => {
  assert.match(buyerSignup, /Create your Kejetia account/);
  assert.match(buyerSignup, /Step \{step \+ 1\} of 3/);
  assert.match(buyerSignup, /Personal details/);
  assert.match(buyerSignup, /Account security/);
  assert.match(buyerSignup, /Terms & consent/);
  assert.match(buyerSignup, /Continue to account security/);
  assert.match(buyerSignup, /Continue to terms/);
  assert.match(buyerSignup, />Back<\/button>/);
  assert.match(buyerSignup, /<main className="[^"]*\bapp-page\b[^"]*\baccount-auth-wallpaper\b[^"]*\bbuyer-signup-page\b[^"]*">/);
  assert.match(storefrontCss, /buyer-signup-page[\s\S]*rgba\(255, 255, 255, 0\.06\)/);
  assert.match(storefrontCss, /account-auth-wallpaper:not\(\.seller-registration-wallpaper\) \.account-card \{[\s\S]*background: #ffffff !important;[\s\S]*backdrop-filter: none !important;[\s\S]*opacity: 1 !important;/);
  assert.match(buyerSignup, /accountType: "buyer"/);
  assert.match(buyerSignup, /\/api\/auth\/signup/);
  assert.match(buyerSignup, /Verify your email \(required\)/);
  assert.match(buyerSignup, /Date of birth/);
  assert.match(buyerSignup, /Terms and privacy/);
  assert.match(buyerSignup, /\/seller\/onboarding/);
  assert.doesNotMatch(buyerSignup, /accountType: "seller"/);
  assert.doesNotMatch(buyerSignup, /Ghana Card number|passport-size photo|business certificate document/i);
});

test("legacy signup URLs route to the standalone buyer page while seller signup URLs route to onboarding", () => {
  assert.match(account, /params\.get\("accountType"\) === "seller" \|\| params\.get\("continue"\) === "seller"/);
  assert.match(account, /window\.location\.replace\("\/seller\/onboarding"\)/);
  assert.match(account, /params\.get\("mode"\) === "signup"/);
  assert.ok(account.includes("setSignupContinuation(safeReturnToForSignup ? `/signup?returnTo="));
  assert.match(account, /window\\.location\\.replace\\(`\\/signup\\$\\{signupParams\\.size/);
  assert.match(sellerOnboarding, /\/api\/auth\/signup/);
});

test("public account menus send ordinary signups to the dedicated buyer route", () => {
  assert.match(home, /href="\/signup" role="menuitem"/);
  assert.match(switcher, /href="\/signup"/);
  assert.ok(account.includes('href={signupContinuation || "/signup"}'));
});

test("buyer signup requires verified email, allows phone verification to be skipped, and enforces buyer role server-side", () => {
  assert.match(buyerSignup, /emailVerificationChallengeId: emailChallengeId/);
  assert.match(buyerSignup, /emailVerificationToken: emailToken/);
  assert.match(buyerSignup, /Verify your email \(required\)/);
  assert.match(buyerSignup, /Phone verification is optional/);
  assert.match(buyerSignup, /verify later in account settings/i);
  assert.doesNotMatch(buyerSignup, /if \(!phoneVerified \|\| !phoneChallengeId \|\| !phoneToken\)/);
  assert.match(buyerSignup, /legalVersion: LEGAL_VERSION/);
  assert.match(signupApi, /Verify your email address before creating your account/);
  assert.match(signupApi, /if \(wantsSeller && \(!phoneVerificationChallengeId \|\| !phoneVerificationToken\)\)/);
  assert.match(signupApi, /Phone OTP is mandatory for sellers, but optional for buyer accounts/);
  assert.match(signupApi, /role: wantsSeller \? "seller" : "buyer"/);
  assert.match(signupApi, /sellerStatus: wantsSeller \? "pending" : "not_seller"/);
});


test("buyers can skip phone OTP at signup and verify their number later in account settings", () => {
  assert.match(settingsPage, /Contact verification/);
  assert.match(settingsPage, /Phone verification is optional/);
  assert.match(settingsPage, /Send phone verification code/);
  assert.match(settingsPage, /Verify phone/);
  assert.match(phoneRequestApi, /signedInEmailVerified/);
  assert.match(phoneRequestApi, /signedInAccount\.emailVerifiedAt instanceof Date/);
  assert.match(phoneVerifyApi, /db\.collection\("users"\)\.updateOne/);
  assert.match(phoneVerifyApi, /phoneVerifiedAt: now/);
});
