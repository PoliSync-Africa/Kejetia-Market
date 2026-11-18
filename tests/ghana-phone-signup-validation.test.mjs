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
const payoutRoute = read("../src/app/api/seller/payout-account/route.ts");
const payoutPage = read("../src/app/seller/payouts/page.tsx");

const exactGhanaMobilePattern = /^\+23354\d{7}$/;

test("only the exact +23354 followed by seven digits format is accepted", () => {
  assert.match("+233541234567", exactGhanaMobilePattern);
  assert.doesNotMatch("0541234567", exactGhanaMobilePattern);
  assert.doesNotMatch("0241234567", exactGhanaMobilePattern);
  assert.doesNotMatch("233541234567", exactGhanaMobilePattern);
  assert.doesNotMatch("+233241234567", exactGhanaMobilePattern);
  assert.doesNotMatch("+23354123456", exactGhanaMobilePattern);
  assert.doesNotMatch("+2335412345678", exactGhanaMobilePattern);
  assert.doesNotMatch("+23354 1234567", exactGhanaMobilePattern);
  assert.doesNotMatch("+233-54-1234567", exactGhanaMobilePattern);
});

test("shared utility applies strict validation and keeps the international prefix while typing", () => {
  assert.ok(phoneUtility.includes('export const GHANA_MOBILE_PATTERN = /^\\+23354\\d{7}$/;'));
  assert.ok(phoneUtility.includes('export const GHANA_MOBILE_HTML_PATTERN = "[+]23354[0-9]{7}";'));
  assert.ok(phoneUtility.includes("return value;"));
  assert.ok(phoneUtility.includes('return (hasLeadingPlus ? "+" : "") + digits;'));
});

test("buyer and standard account signup fields require 13 characters including plus", () => {
  assert.ok(signupPage.includes('pattern="[+]23354[0-9]{7}" minLength={13} maxLength={13}'));
  assert.ok(signupPage.includes('placeholder="+233541234567 (optional)"'));
  assert.ok(signupPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.ok(accountPage.includes('pattern="[+]23354[0-9]{7}" minLength={13} maxLength={13}'));
  assert.ok(accountPage.includes('placeholder="+233541234567 (optional)"'));
  assert.ok(accountPage.includes("normalizeGhanaMobilePhone(form.phone)"));
  assert.match(signupRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(signupRoute.includes('!/^\\+23354[0-9]{7}$/.test(phone)'));
  assert.ok(signupRoute.includes("+233541234567"));
});

test("seller onboarding enforces the exact format in the UI and server API", () => {
  assert.ok(sellerPage.includes('pattern="[+]23354[0-9]{7}" minLength={13} maxLength={13}'));
  assert.ok(sellerPage.includes('placeholder="+233541234567"'));
  assert.ok(sellerPage.includes("Enter +23354 followed by exactly seven digits."));
  assert.match(sellerOnboardRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(sellerOnboardRoute.includes("+233541234567"));
});

test("settings and advertiser signup enforce the exact format", () => {
  assert.ok(settingsPage.includes('pattern="[+]23354[0-9]{7}" minLength={13} maxLength={13}'));
  assert.ok(settingsPage.includes('placeholder="+233541234567"'));
  assert.match(settingsPage, /normalizeGhanaMobilePhone\(accountPhone\)/);
  assert.ok(advertiserPage.includes('pattern="[+]23354[0-9]{7}" minLength={13} maxLength={13}'));
  assert.ok(advertiserPage.includes('placeholder="+233541234567"'));
  assert.match(advertiserPage, /normalizeGhanaMobilePhone\(value\)/);
  assert.match(advertiserRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.ok(advertiserRoute.includes("+233541234567"));
});

test("mobile-money payout destination uses the exact canonical phone format", () => {
  assert.ok(payoutRoute.includes('!/^\\+23354[0-9]{7}$/.test(accountNumber)'));
  assert.ok(payoutPage.includes('pattern={method === "mobile_money" ? "[+]23354[0-9]{7}" : undefined}'));
  assert.ok(payoutPage.includes('maxLength={method === "mobile_money" ? 13 : 40}'));
});
