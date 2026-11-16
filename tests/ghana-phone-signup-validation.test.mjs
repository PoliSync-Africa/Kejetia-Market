import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountPage = read("../src/app/account/page.tsx");
const signupRoute = read("../src/app/api/auth/signup/route.ts");
const sellerPage = read("../src/app/seller/onboarding/page.tsx");
const sellerOnboardRoute = read("../src/app/api/seller/onboard/route.ts");
const advertiserPage = read("../src/app/advertiser/signup/page.tsx");
const advertiserRoute = read("../src/app/api/advertiser/signup/route.ts");

const ghanaMobilePattern = /^0[25]\d{8}$/;

test("Ghana signup phone numbers must contain exactly ten local digits", () => {
  assert.match("0241234567", ghanaMobilePattern);
  assert.match("0541234567", ghanaMobilePattern);
  assert.doesNotMatch("241234567", ghanaMobilePattern);
  assert.doesNotMatch("+233241234567", ghanaMobilePattern);
  assert.doesNotMatch("024123456", ghanaMobilePattern);
  assert.doesNotMatch("02412345678", ghanaMobilePattern);
  assert.doesNotMatch("0341234567", ghanaMobilePattern);
});

test("normal customer signup requires email but validates a phone only when one is supplied", () => {
  assert.match(accountPage, /pattern="0\[25\]\[0-9\]\{8\}"/);
  assert.match(accountPage, /maxLength=\{10\}/);
  assert.match(accountPage, /form\.phone\.trim\(\) && !\/\^0\[25\]\\d\{8\}\$\//);
  assert.match(accountPage, /exactly 10 digits, or leave it blank and verify it later/);
  assert.match(signupRoute, /phoneDigits/);
  assert.match(signupRoute, /\(wantsSeller \|\| submittedPhone\)/);
  assert.match(signupRoute, /exactly 10 digits, for example 0241234567/);
  assert.match(signupRoute, /An email address is required to create an account/);
});;

test("seller onboarding requires ten-digit local phone input and validates server-side", () => {
  assert.match(sellerPage, /pattern="0\[25\]\[0-9\]\{8\}"/);
  assert.match(sellerPage, /maxLength=\{10\}/);
  assert.match(sellerPage, /Enter all 10 digits, including the leading zero/);
  assert.match(sellerOnboardRoute, /exactly 10 digits, for example 0241234567/);
  assert.match(signupRoute, /submittedPhone\.replace/);
});

test("advertiser signup requires ten-digit local phone input and validates server-side", () => {
  assert.match(advertiserPage, /pattern="0\[25\]\[0-9\]\{8\}"/);
  assert.match(advertiserPage, /maxLength=\{10\}/);
  assert.match(advertiserPage, /isValidGhanaMobile\(form\.phone\)/);
  assert.match(advertiserRoute, /exactly 10 digits, for example 0241234567/);
});
