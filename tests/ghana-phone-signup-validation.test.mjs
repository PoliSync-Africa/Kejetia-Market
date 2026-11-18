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

const internationalGhanaMobilePattern = /^\\+233[25]\\d{8}$/;

test("Ghana mobile numbers accept only exact +233 international format", () => {
  assert.match("+233241234567", internationalGhanaMobilePattern);
  assert.match("+233541234567", internationalGhanaMobilePattern);
  assert.doesNotMatch("0241234567", internationalGhanaMobilePattern);
  assert.doesNotMatch("233241234567", internationalGhanaMobilePattern);
  assert.doesNotMatch("+23324123456", internationalGhanaMobilePattern);
  assert.doesNotMatch("+2332412345678", internationalGhanaMobilePattern);
  assert.doesNotMatch("+233 241234567", internationalGhanaMobilePattern);
  assert.doesNotMatch("+233341234567", internationalGhanaMobilePattern);
});

test("shared Ghana mobile utility requires strict international E.164 input", () => {
  assert.ok(phoneUtility.includes('return /^\\\\+233[25]\\\\d{8}$/.test(value) ? value : null;'));
  assert.ok(phoneUtility.includes('if (trimmed.startsWith("+")) return "+" + digits.slice(0, 12);'));
  assert.ok(phoneUtility.includes('return digits.slice(0, 13);'));
  assert.ok(!phoneUtility.includes('raw.startsWith("0")'));
  assert.ok(!phoneUtility.includes('raw.startsWith("233")'));
});

test("buyer signup and account signup require +233 international Ghana phone numbers", () => {
  assert.ok(signupPage.includes("maxLength={13}"));
  assert.ok(signupPage.includes("[+]233[25][0-9]{8}"));
  assert.ok(signupPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.ok(accountPage.includes("maxLength={13}"));
  assert.ok(accountPage.includes("[+]233[25][0-9]{8}"));
  assert.ok(accountPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.match(signupRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(signupRoute, /exact format [+]233241234567/);
});

test("seller onboarding requires +233 international Ghana mobile format and validates server-side", () => {
  assert.ok(sellerPage.includes("maxLength={13}"));
  assert.ok(sellerPage.includes("[+]233[25][0-9]{8}"));
  assert.ok(sellerPage.includes("Enter the international format +233241234567"));
  assert.match(sellerOnboardRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(sellerOnboardRoute, /exact format [+]233241234567/);
});

test("settings and advertiser signup require international Ghana phone numbers", () => {
  assert.ok(settingsPage.includes("maxLength={13}"));
  assert.ok(settingsPage.includes("[+]233[25][0-9]{8}"));
  assert.match(settingsPage, /normalizeGhanaMobilePhone\(accountPhone\)/);
  assert.ok(advertiserPage.includes("maxLength={13}"));
  assert.ok(advertiserPage.includes("[+]233[25][0-9]{8}"));
  assert.match(advertiserPage, /normalizeGhanaMobilePhone\(value\)/);
  assert.match(advertiserRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(advertiserRoute.includes("exact format +233241234567"));
});
