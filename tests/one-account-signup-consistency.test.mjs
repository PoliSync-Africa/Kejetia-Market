import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const signup = read("../src/app/signup/page.tsx");
const account = read("../src/app/account/page.tsx");

test("standalone signup exposes a working required legal-consent control", () => {
  assert.match(signup, /checked=\{form\.legalConsent\}/);
  assert.match(signup, /onChange=\{e => setForm\(current => \(\{ \.\.\.current, legalConsent: e\.target\.checked \}\)\)\}/);
  assert.match(signup, /I agree to the Terms and Conditions and applicable policies\./);
  assert.match(signup, /disabled=\{busy \|\| \(step === 2 && \(!form\.legalConsent \|\| !emailVerified\)\)\}/);
});

test("signup and account registration use the same legal consent and phone verification policy", () => {
  assert.match(signup, /Ghana mobile number \(optional\)/);
  assert.match(signup, /No phone OTP is required during registration\./);
  assert.match(account, /Phone numbers are contact details only|Phone OTP is not used during registration/);
  assert.match(account, /I agree to the Terms and Conditions and applicable policies\./);
});

test("signup selling invitation accurately describes the same-account personal listing path", () => {
  assert.match(signup, /Start selling with your account/);
  assert.match(signup, /Use this same account to post personal listings/);
  assert.match(signup, /set up a shop later/);
  assert.doesNotMatch(signup, /Vendor approval is a separate process/);
});

test("ordinary account age requirement remains distinct from vendor eligibility", () => {
  assert.match(signup, /You must be at least 18/);
  assert.match(signup, /accountType: "buyer"/);
  assert.match(signup, /You can set up a shop later/);
});
