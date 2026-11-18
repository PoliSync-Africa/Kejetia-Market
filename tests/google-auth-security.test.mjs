import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const start = read("../src/app/api/auth/google/start/route.ts");
const callback = read("../src/app/api/auth/google/callback/route.ts");
const pending = read("../src/app/api/auth/google/pending/route.ts");
const accountPage = read("../src/app/account/page.tsx");
const signupPage = read("../src/app/signup/page.tsx");
const searchConsole = read("../src/app/api/super-admin/search-console/route.ts");

test("Google account sign-in and sign-up entry point is disabled", () => {
  assert.match(start, /status: 410/);
  assert.match(start, /Google sign-in and sign-up are no longer supported/);
  assert.match(callback, /external-auth-disabled/);
  assert.doesNotMatch(callback, /createSession|verifyGoogleIdToken|oauth2\.googleapis\.com/);
  assert.match(pending, /status: 410/);
});

test("Account and buyer signup pages use Kejetia's native account flow only", () => {
  assert.doesNotMatch(accountPage, /Sign in with Google|Sign up with Google|beginGoogleAuth|\/api\/auth\/google\/start/);
  assert.doesNotMatch(signupPage, /Continue with Google|beginGoogleSignup|\/api\/auth\/google\/start/);
  assert.match(accountPage, /Verify your email address with the code before creating your account/);
  assert.match(signupPage, /\/api\/auth\/signup/);
});

test("Google Search Console integration remains independent and enabled", () => {
  assert.match(searchConsole, /GOOGLE_SEARCH_CONSOLE_CLIENT_ID/);
  assert.match(searchConsole, /GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET/);
  assert.match(searchConsole, /GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN/);
});
