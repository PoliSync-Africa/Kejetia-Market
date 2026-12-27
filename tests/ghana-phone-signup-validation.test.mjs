import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const signupPage = read("../src/app/signup/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");
const signinRoute = read("../src/app/api/auth/signin/route.ts");
const sellerPage = read("../src/app/seller/onboarding/page.tsx");
const sellerOnboardRoute = read("../src/app/api/seller/onboard/route.ts");
const advertiserPage = read("../src/app/advertiser/signup/page.tsx");
const advertiserRoute = read("../src/app/api/advertiser/signup/route.ts");
const settingsPage = read("../src/app/settings/page.tsx");
const phoneUtility = read("../src/lib/ghana-mobile.ts");
const authLibrary = read("../src/lib/auth.ts");
const staffPage = read("../src/app/admin/staff/page.tsx");
const staffRoute = read("../src/app/api/super-admin/staff/route.ts");
const sellerWorkspacePage = read("../src/app/seller/page.tsx");

const internationalGhanaPhonePattern = /^\+233\d{9}$/;

test("phone number must be exactly +233 followed by nine digits", () => {
  assert.match("+233241234567", internationalGhanaPhonePattern);
  assert.match("+233541234567", internationalGhanaPhonePattern);
  // No carrier-specific prefix restriction: any nine digits after +233 are accepted.
  assert.match("+233301234567", internationalGhanaPhonePattern);
  assert.match("+233000000000", internationalGhanaPhonePattern);

  assert.doesNotMatch("0241234567", internationalGhanaPhonePattern);
  assert.doesNotMatch("233241234567", internationalGhanaPhonePattern);
  assert.doesNotMatch("+234241234567", internationalGhanaPhonePattern);
  assert.doesNotMatch("+23324123456", internationalGhanaPhonePattern);
  assert.doesNotMatch("+2332412345678", internationalGhanaPhonePattern);
  assert.doesNotMatch("+233 241234567", internationalGhanaPhonePattern);
  assert.doesNotMatch("+233-241-234-567", internationalGhanaPhonePattern);
});

test("shared Ghana phone helper enforces only +233 and exactly nine following digits", () => {
  assert.ok(phoneUtility.includes('return /^\\+233\\d{9}$/.test(value) ? value : null;'));
  assert.ok(phoneUtility.includes('if (trimmed.startsWith("+") || digits.startsWith("233"))'));
  assert.ok(phoneUtility.includes('return "+" + digits;'));
});

test("buyer signup and account signup enforce the exact 13-character phone format", () => {
  for (const page of [signupPage, accountPage]) {
    assert.ok(page.includes('[+]233[0-9]{9}'));
    assert.ok(page.includes("minLength={13}"));
    assert.ok(page.includes("maxLength={13}"));
  }
  assert.ok(signupPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.ok(accountPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.match(signupRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(signupRoute.includes("exact format +233xxxxxxxxx"));
});

test("personal listing contact numbers use the shared Ghana phone validator", () => {
  const sell = read("../src/app/sell/page.tsx");
  const listings = read("../src/app/api/listings/route.ts");
  assert.match(sell, /Call number<input required type="tel"/);
  assert.match(sell, /WhatsApp number \(optional\)/);
  assert.match(listings, /normalizeGhanaMobilePhone\(typeof body\.phone === "string" \? body\.phone : user\.phone \|\| ""\)/);
  assert.match(listings, /normalizeGhanaMobilePhone\(whatsappInput\)/);
});
test("settings and advertiser signup enforce the exact +233 format", () => {
  for (const page of [settingsPage, advertiserPage]) {
    assert.ok(page.includes('[+]233[0-9]{9}'));
    assert.ok(page.includes("minLength={13}"));
    assert.ok(page.includes("maxLength={13}"));
  }
  assert.match(settingsPage, /normalizeGhanaMobilePhone\(accountPhone\)/);
  assert.match(advertiserPage, /normalizeGhanaMobilePhone\(value\)/);
  assert.match(advertiserRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(advertiserRoute.includes("exact format +233xxxxxxxxx"));
});


test("phone sign-in, staff creation, and seller profile use the same strict country-code rule", () => {
  assert.ok(authLibrary.includes('return normalizeGhanaMobilePhone(value) || "";'));
  assert.ok(signinRoute.includes("if (!email && !phone)"));
  assert.ok(signinRoute.includes("exact format +233xxxxxxxxx"));
  assert.ok(staffPage.includes('pattern="[+]233[0-9]{9}"'));
  assert.ok(staffPage.includes("minLength={13}"));
  assert.ok(staffPage.includes("maxLength={13}"));
  assert.ok(staffPage.includes("formatGhanaMobileInput"));
  assert.ok(staffRoute.includes("submittedPhone && !phone"));
  assert.ok(staffRoute.includes("exact format +233xxxxxxxxx"));
  const personalSellPage = read("../src/app/sell/page.tsx");
  assert.ok(sellerWorkspacePage.includes('href="/sell"'));
  assert.match(personalSellPage, /Call number<input required type="tel"/);
  assert.match(personalSellPage, /WhatsApp number \(optional\)/);
  assert.ok(sellerOnboardRoute.includes("normalizeGhanaMobilePhone"));
});

test("personal listing submission does not require a payout destination", () => {
  const sell = read("../src/app/sell/page.tsx");
  assert.match(sell, /Submit listing for review/);
  assert.doesNotMatch(sell, /payoutAccountNumber|payoutBankCode|payoutProvider|Payout Setup|payoutMethod/);
});
test("personal listing phone input preserves pasted input for server validation", () => {
  const sell = read("../src/app/sell/page.tsx");
  const listings = read("../src/app/api/listings/route.ts");
  assert.match(sell, /Call number<input required type="tel" maxLength=\{40\}/);
  assert.match(listings, /normalizeGhanaMobilePhone/);
  assert.match(listings, /normalizeGhanaMobilePhone\(typeof body\.phone === "string" \? body\.phone : user\.phone \|\| ""\)/);
  assert.match(listings, /!phone \|\|/);
});