import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const advertiserSignupRoute = read("../src/app/api/advertiser/signup/route.ts");
const advertiserSignupPage = read("../src/app/advertiser/signup/page.tsx");
const verifyEmailRoute = read("../src/app/api/auth/verify-email/route.ts");
const resendVerificationRoute = read("../src/app/api/auth/resend-verification/route.ts");
const auth = read("../src/lib/auth.ts");
const signInRoute = read("../src/app/api/auth/signin/route.ts");
const accountPage = read("../src/app/account/page.tsx");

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

test("active sessions and sign-in reject legacy unverified advertiser accounts", () => {
  assert.match(auth, /legacyUnverifiedAdvertiser/);
  assert.match(auth, /user\.emailVerificationRequired === true && !user\.emailVerifiedAt/);
  assert.match(signInRoute, /legacyUnverifiedAdvertiser/);
  assert.match(signInRoute, /requiresEmailVerification: true/);
  const verificationRedirect = accountPage.indexOf("if (data.requiresEmailVerification === true)");
  const genericErrorBlock = accountPage.indexOf('if (!response.ok) {\n        const serverMessage = typeof data.error === "string" ? data.error : "Unable to complete the request.";');
  assert.ok(verificationRedirect !== -1 && genericErrorBlock !== -1 && verificationRedirect < genericErrorBlock);
});

test("email resend and verification can recover legacy unverified advertiser accounts", () => {
  assert.match(verifyEmailRoute, /emailVerificationRequired: true/);
  assert.match(verifyEmailRoute, /advertiserAccount: true, verified: \{ \$ne: true \}, emailVerifiedAt: \{ \$exists: false \}/);
  assert.match(verifyEmailRoute, /await createSession\(user\._id\)/);
  assert.match(resendVerificationRoute, /emailVerificationRequired: true/);
  assert.match(resendVerificationRoute, /advertiserAccount: true, verified: \{ \$ne: true \}, emailVerifiedAt: \{ \$exists: false \}/);
  assert.match(resendVerificationRoute, /hashEmailVerificationCode\(code\)/);
});

test("verification resends are rate-limited by normalized email and trusted client IP before account lookup", () => {
  assert.match(resendVerificationRoute, /consumeAuthRateLimit\(db, emailKey, 5, 60 \* 60 \* 1000, now\)/);
  assert.match(resendVerificationRoute, /consumeAuthRateLimit\(db, ipKey, 20, 60 \* 60 \* 1000, now\)/);
  assert.match(resendVerificationRoute, /getTrustedClientIp\(request\)/);
  assert.ok(resendVerificationRoute.indexOf("const emailAllowed") < resendVerificationRoute.indexOf('const user = await db.collection("users").findOne'));
  assert.match(resendVerificationRoute, /verification-resend:email:/);
  assert.match(resendVerificationRoute, /verification-resend:ip:/);
});
