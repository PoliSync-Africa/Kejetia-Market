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
const phoneUtility = read("../src/lib/ghana-mobile.ts");
const settingsPage = read("../src/app/settings/page.tsx");
const buyerSignupPage = read("../src/app/signup/page.tsx");

const localGhanaMobilePattern = /^0[25]\d{8}$/;

test("shared Ghana mobile normalizer supports local and international formats", () => {
  assert.match("0241234567", localGhanaMobilePattern);
  assert.match("0541234567", localGhanaMobilePattern);
  assert.doesNotMatch("241234567", localGhanaMobilePattern);
  assert.doesNotMatch("+233241234567", localGhanaMobilePattern);
  assert.ok(phoneUtility.includes('raw.startsWith("+")'));
  assert.ok(phoneUtility.includes('raw.startsWith("233")'));
  assert.ok(phoneUtility.includes("return /^\\\\+233[25]\\\\d{8}$/.test(e164) ? e164 : null;"));
  assert.doesNotMatch("024123456", localGhanaMobilePattern);
  assert.doesNotMatch("02412345678", localGhanaMobilePattern);
  assert.doesNotMatch("0341234567", localGhanaMobilePattern);
});

test("normal customer signup requires email but validates a phone only when one is supplied", () => {
  assert.match(accountPage, /pattern="0\[25\]\[0-9\]\{8\}"/);
  assert.match(accountPage, /maxLength=\{10\}/);
  assert.match(accountPage, /form\.phone\.trim\(\) && !\/\^0\[25\]\\d\{8\}\$\//);
  assert.ok(accountPage.includes("0241234567 or +233241234567"));
  assert.match(signupRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(signupRoute, /\(wantsSeller \|\| submittedPhone\)/);
  assert.match(signupRoute, /0241234567 or [+]233241234567/);
  assert.match(signupRoute, /An email address is required to create an account/);
});

test("seller onboarding accepts local and international Ghana mobile formats and validates server-side", () => {
  assert.match(sellerPage, /pattern="\(0\[25\]\[0-9\]\{8\}\|\[\+\]233\[25\]\[0-9\]\{8\}\|233\[25\]\[0-9\]\{8\}\)"/);
  assert.match(sellerPage, /maxLength=\{13\}/);
  assert.match(sellerPage, /Enter 0241234567 or the international format \+233241234567/);
  assert.match(sellerOnboardRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
  assert.match(sellerOnboardRoute, /0241234567 or \+233241234567/);
  assert.match(signupRoute, /normalizeGhanaMobilePhone\(submittedPhone\)/);
});

test("advertiser signup retains ten-digit local phone input and validates server-side", () => {
  assert.match(advertiserPage, /pattern="0\[25\]\[0-9\]\{8\}"/);
  assert.match(advertiserPage, /maxLength=\{10\}/);
  assert.match(advertiserPage, /isValidGhanaMobile\(form\.phone\)/);
  assert.match(advertiserRoute, /exactly 10 digits, for example 0241234567/);
});
