import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const account = read("../src/app/account/page.tsx");
const orders = read("../src/app/orders/page.tsx");
const signup = read("../src/app/signup/page.tsx");
const verifyEmail = read("../src/app/verify-email/page.tsx");
const mfa = read("../src/app/account/mfa/page.tsx");

test("sensitive homepage actions preserve saved-item and message destinations", () => {
  assert.match(homepage, /returnTo=%2F%3Fnotifications%3D1&authReason=notifications/);
  assert.match(homepage, /returnTo=%2F%3Fsaved%3D1&authReason=saved/);
  assert.match(homepage, /returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile/);
});

test("sign-in guidance covers only active account actions", () => {
  for (const reason of ["orders", "notifications", "saved", "profile"]) assert.ok(account.includes(`${reason}: "Sign in to`));
  assert.doesNotMatch(account, /checkout:|cart:/);
  assert.match(account, /redirectNotice && !user/);
  assert.match(account, /signupContinuation \|\| "\/signup"/);
  assert.match(orders, /returnTo=%2Forders&authReason=orders/);
});

test("signup, MFA, and email verification accept only active allowlisted return paths", () => {
  for (const source of [signup, verifyEmail, mfa]) {
    assert.doesNotMatch(source, /\/cart|\/checkout\?orderId/);
  }
  assert.match(signup, /safeReturnTo/);
  assert.match(verifyEmail, /requestedReturnTo === "\/orders"/);
});

test("retired buyer routes do not exist", () => {
  for (const path of ["../src/app/cart", "../src/app/checkout", "../src/app/api/cart"]) {
    assert.equal(existsSync(new URL(path, import.meta.url)), false);
  }
});
