import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const helper = read("../src/lib/google-oauth.ts");
const start = read("../src/app/api/auth/google/start/route.ts");
const callback = read("../src/app/api/auth/google/callback/route.ts");
const pending = read("../src/app/api/auth/google/pending/route.ts");
const searchConsole = read("../src/app/api/super-admin/search-console/route.ts");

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
