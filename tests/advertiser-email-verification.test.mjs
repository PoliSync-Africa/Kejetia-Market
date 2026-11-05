import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const advertiserSignupRoute = read("../src/app/api/advertiser/signup/route.ts");
const advertiserSignupPage = read("../src/app/advertiser/signup/page.tsx");
const verifyEmailRoute = read("../src/app/api/auth/verify-email/route.ts");
const resendVerificationRoute = read("../src/app/api/auth/resend-verification/route.ts");

test("new advertiser registrations require email OTP before a session is created", () => {
  assert.match(advertiserSignupRoute, /emailVerificationRequired: true/);
  assert.match(advertiserSignupRoute, /email_verification_codes/);
  assert.match(advertiserSignupRoute, /hashEmailVerificationCode\(code\)/);
  assert.match(advertiserSignupRoute, /expiresAt: new Date\(now\.getTime\(\) \+ 10 \* 60_000\)/);
  assert.match(advertiserSignupRoute, /await sendBrevoEmail\(/);
  assert.match(advertiserSignupRoute, /requiresEmailVerification: true/);
  assert.doesNotMatch(advertiserSignupRoute, /createSession\s*\(/);
});

test("advertiser signup redirects new accounts to the existing verification screen", () => {
  assert.match(advertiserSignupPage, /data\.requiresEmailVerification === true/);
  assert.match(advertiserSignupPage, /\/verify-email\?email=/);
  assert.ok(advertiserSignupPage.indexOf("data.requiresEmailVerification === true") < advertiserSignupPage.indexOf('router.replace(data.redirectTo || "/advertise")'));
});

test("the existing verification and resend endpoints support advertiser accounts", () => {
  assert.match(verifyEmailRoute, /emailVerificationRequired: true/);
  assert.match(verifyEmailRoute, /await createSession\(user\._id\)/);
  assert.match(resendVerificationRoute, /emailVerificationRequired: true/);
  assert.match(resendVerificationRoute, /hashEmailVerificationCode\(code\)/);
});
