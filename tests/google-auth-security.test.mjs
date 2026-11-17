import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const helper = read("../src/lib/google-oauth.ts");
const start = read("../src/app/api/auth/google/start/route.ts");
const callback = read("../src/app/api/auth/google/callback/route.ts");
const pending = read("../src/app/api/auth/google/pending/route.ts");
const searchConsole = read("../src/app/api/super-admin/search-console/route.ts");
const sessionAuth = read("../src/lib/auth.ts");
const passwordSignin = read("../src/app/api/auth/signin/route.ts");

test("Google ID tokens are signature-, audience-, issuer-, expiry- and email-verified", () => {
  assert.match(helper, /createPublicKey/);
  assert.match(helper, /verifySignature/);
  assert.match(helper, /audiences\.includes\(clientId\)/);
  assert.match(helper, /claims\.exp <= now/);
  assert.match(helper, /email_verified/);
});

test("Google OAuth uses signed state, nonce cookie and a fixed configured redirect URI", () => {
  assert.match(start, /signGoogleState/);
  assert.match(start, /GOOGLE_AUTH_REDIRECT_URI/);
  assert.match(start, /STATE_COOKIE/);
  assert.match(start, /code_challenge_method: "S256"/);
  assert.match(start, /nonce,/);
  assert.match(callback, /verifySignedGooglePayload/);
  assert.match(callback, /payload\.nonce !== stateCookie/);
  assert.match(callback, /identity\.nonce !== payload\.nonce/);
  assert.match(callback, /code_verifier: codeVerifier/);
  assert.match(callback, /GOOGLE_CLIENT_SECRET/);
});

test("Google login requests only basic identity scopes and does not force repeated prompts", () => {
  assert.match(start, /scope: "openid email profile"/);
  assert.doesNotMatch(start, /prompt\s*:/);
});

test("Google sign-up does not bypass required marketplace registration verification", () => {
  assert.match(callback, /searchParams\.set\("google"/);
  assert.match(callback, /signup-required/);
  assert.match(callback, /PENDING_COOKIE/);
  assert.match(pending, /verifySignedGooglePayload/);
  assert.match(pending, /expiresAt/);
  assert.match(callback, /admin.*super_admin/);
  assert.match(callback, /emailVerificationRequired/);
});

test("Google authentication remains separate from Search Console credentials", () => {
  assert.match(searchConsole, /GOOGLE_SEARCH_CONSOLE_CLIENT_ID/);
  assert.match(searchConsole, /GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET/);
  assert.doesNotMatch(start, /GOOGLE_SEARCH_CONSOLE_CLIENT_ID/);
  assert.doesNotMatch(callback, /GOOGLE_SEARCH_CONSOLE_CLIENT_ID/);
});


test("Google sign-in requires an existing provider link and never auto-links by email", () => {
  assert.match(callback, /findOne\(\{ googleSubject: identity\.sub \}\)/);
  assert.match(callback, /payload\.intent === "signin"/);
  assert.match(callback, /signup-required/);
  assert.match(callback, /existingEmailAccount/);
  assert.match(callback, /account-exists/);
  assert.doesNotMatch(callback, /if \(!user\) user = await db\.collection\("users"\)\.findOne\(\{ email: identity\.email \}\)/);
});

test("Google signup entry point starts OAuth directly and requires current terms consent", () => {
  const signupPage = read("../src/app/signup/page.tsx");
  assert.match(signupPage, /async function beginGoogleSignup\(\)/);
  assert.match(signupPage, /fetch\("\/api\/auth\/google\/start"/);
  assert.match(signupPage, /intent: "signup", legalConsent: true, legalVersion: LEGAL_VERSION/);
  assert.match(signupPage, /if \(!form\.legalConsent\)/);
  assert.match(signupPage, /onClick=\{\(\) => void beginGoogleSignup\(\)\}/);
  assert.doesNotMatch(signupPage, /href="\/account\?mode=signup"/);
});

test("Buyer Google signup uses branded marketplace identity and accessible secure-action feedback", () => {
  const signupPage = read("../src/app/signup/page.tsx");
  assert.match(signupPage, /KEJETIA <span[^>]*>MARKET<\/span>/);
  assert.match(signupPage, /aria-label="Continue sign-up with Google"/);
  assert.match(signupPage, /aria-busy=\{googleBusy\}/);
  assert.match(signupPage, /Continue with Google[\s\S]*?<\/button>[\s\S]*?<p className="muted" role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(signupPage, /role="status" aria-live="polite" aria-atomic="true"[\s\S]*?googleBusy \? "Securely connecting to Google…"/);
  assert.match(signupPage, /Use your Google account for a faster, secure start/);
  const googleButton = signupPage.match(/<button type="button" onClick=\{\(\) => void beginGoogleSignup\(\)\}[\s\S]*?<\/button>/)?.[0] || "";
  assert.doesNotMatch(googleButton, /role="status"|aria-live=/);
});

test("Google signup trusts its verified email claim and allows optional buyer phone verification", () => {
  const phoneRequest = read("../src/app/api/seller/phone-verification/request/route.ts");
  const signupPage = read("../src/app/signup/page.tsx");
  const accountPage = read("../src/app/account/page.tsx");
  const signupRoute = read("../src/app/api/auth/signup/route.ts");
  assert.match(phoneRequest, /kejetia_google_signup_pending/);
  assert.match(phoneRequest, /googleEmailVerified/);
  assert.match(phoneRequest, /if \(!googleEmailVerified && !signedInEmailVerified\)/);
  assert.match(callback, /path: "\/api"/);
  assert.match(signupPage, /Continue with Google/);
  assert.match(signupPage, /Phone verification is optional/);
  assert.match(accountPage, /setGoogleEmailVerified\(true\)/);
  assert.match(accountPage, /googleEmailVerified &&/);
  assert.match(phoneRequest, /sendSellerPhoneVerificationSms/);
  assert.match(signupRoute, /if \(!googleSubject\)/);
  assert.match(signupRoute, /if \(wantsSeller && \(!phoneVerificationChallengeId \|\| !phoneVerificationToken\)\)/);
});;

test("Google signup binds the verified provider subject only from the signed HttpOnly pending cookie", () => {
  const signupRoute = read("../src/app/api/auth/signup/route.ts");
  assert.match(callback, /sub: identity\.sub/);
  assert.match(callback, /path: "\/api"/);
  assert.match(pending, /signed HttpOnly cookie/);
  assert.match(signupRoute, /verifySignedGooglePayload/);
  assert.match(signupRoute, /pending\.email !== email/);
  assert.match(signupRoute, /\.\.\.\(googleSubject \? \{ googleSubject \} : \{\}\)/);
  assert.match(signupRoute, /clearGoogleSignupCookie/);
  // Unique database indexes live in the shared marketplace index initializer,
  // while signup handles duplicate-key races when inserting a new account.
  const marketplace = read("../src/lib/marketplace.ts");
  assert.match(marketplace, /createIndex\(\{ email: 1 \}, \{ unique: true/);
  assert.match(marketplace, /createIndex\(\{ phone: 1 \}, \{ unique: true/);
  assert.match(marketplace, /createIndex\(\{ googleSubject: 1 \}, \{ unique: true/);
  assert.match(signupRoute, /code === 11000/);
  assert.match(signupRoute, /already exists with that email address or phone number/);
});


test("suspended and deletion-restricted accounts cannot reuse an existing marketplace session", () => {
  assert.match(sessionAuth, /user\.disabledAt/);
  assert.match(sessionAuth, /user\.suspendedAt/);
  assert.match(sessionAuth, /user\.accountGovernance\?\.status === "suspended"/);
  assert.match(sessionAuth, /user\.deletionRequestedAt && user\.scheduledDeletionAt/);
});

test("password sign-in cannot override suspension through deletion cancellation", () => {
  assert.match(passwordSignin, /user\?\.suspendedAt \|\| user\?\.accountGovernance\?\.status === "suspended"/);
  assert.match(passwordSignin, /deletionRestricted = Boolean\(user\?\.deletionRequestedAt && user\?\.scheduledDeletionAt\)/);
  assert.match(passwordSignin, /if \(accountSuspended \|\| \(deletionRestricted && !cancellableDeletion\)\)/);
  assert.match(passwordSignin, /cancellableDeletion = Boolean\(deletionPending && user\?\.disabledByAccountDeletion === true && !accountSuspended\)/);
});
