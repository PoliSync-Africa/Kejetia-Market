import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const signupPage = read("../src/app/signup/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");
const sellerPage = read("../src/app/seller/onboarding/page.tsx");
const sellerOnboardRoute = read("../src/app/api/seller/onboard/route.ts");
const advertiserPage = read("../src/app/advertiser/signup/page.tsx");
const advertiserRoute = read("../src/app/api/advertiser/signup/route.ts");
const settingsPage = read("../src/app/settings/page.tsx");
const phoneUtility = read("../src/lib/ghana-mobile.ts");

const localGhanaMobilePattern = /^0[25]\d{8}$/;

test("Ghana mobile formats distinguish valid local numbers from malformed local numbers", () => {
  assert.match("0241234567", localGhanaMobilePattern);
  assert.match("0541234567", localGhanaMobilePattern);
  assert.doesNotMatch("241234567", localGhanaMobilePattern);
  assert.doesNotMatch("024123456", localGhanaMobilePattern);
  assert.doesNotMatch("02412345678", localGhanaMobilePattern);
  assert.doesNotMatch("0341234567", localGhanaMobilePattern);
});

test("shared Ghana mobile utility accepts local and international prefixes and canonicalizes to E.164", () => {
  assert.ok(phoneUtility.includes('raw.startsWith("+")'));
  assert.ok(phoneUtility.includes('raw.startsWith("233")'));
  assert.ok(phoneUtility.includes('return /^\\+233[25]\\d{8}$/.test(e164) ? e164 : null;'));
  assert.ok(phoneUtility.includes('return "+" + digits.slice(0, 12);'));
});

test("buyer signup and account signup accept local or international Ghana phone numbers", () => {
  assert.ok(signupPage.includes("maxLength={13}"));
  assert.ok(signupPage.includes("[+]233[25][0-9]{8}"));
  assert.ok(signupPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.ok(accountPage.includes("maxLength={13}"));
  assert.ok(accountPage.includes("[+]233[25][0-9]{8}"));
  assert.ok(accountPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.match(signupRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(signupRoute, /0241234567 or [+]233241234567/);
});

test("seller onboarding accepts local and international Ghana mobile formats and validates server-side", () => {
  assert.ok(sellerPage.includes("maxLength={13}"));
  assert.ok(sellerPage.includes("[+]233[25][0-9]{8}"));
  assert.ok(sellerPage.includes("Enter 0241234567 or the international format +233241234567"));
  assert.match(sellerOnboardRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(sellerOnboardRoute, /0241234567 or [+]233241234567/);
});

test("settings and advertiser signup accept international Ghana phone numbers", () => {
  assert.ok(settingsPage.includes("maxLength={13}"));
  assert.ok(settingsPage.includes("[+]233[25][0-9]{8}"));
  assert.match(settingsPage, /normalizeGhanaMobilePhone\(accountPhone\)/);
  assert.ok(advertiserPage.includes("maxLength={13}"));
  assert.ok(advertiserPage.includes("[+]233[25][0-9]{8}"));
  assert.match(advertiserPage, /normalizeGhanaMobilePhone\(value\)/);
  assert.match(advertiserRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(advertiserRoute.includes("0241234567 or +233241234567"));
});
