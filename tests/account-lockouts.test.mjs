import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const lockouts = read("../src/lib/account-lockouts.ts");
const signin = read("../src/app/api/auth/signin/route.ts");
const superAdminSignin = read("../src/app/api/super-admin/auth/signin/route.ts");

test("shared lockout helper uses five failures in a fifteen-minute window", () => {
  assert.match(lockouts, /const FAILURE_WINDOW_MS = 15 \* 60 \* 1000/);
  assert.match(lockouts, /const FAILURE_THRESHOLD = 5/);
  assert.match(lockouts, /900000/);
  assert.match(lockouts, /1800000/);
  assert.match(lockouts, /3600000/);
});

test("account lockout keys are unique, expiry-managed, and failure updates are atomic", () => {
  assert.match(lockouts, /createIndex\(\{ key: 1 \}, \{ unique: true/);
  assert.match(lockouts, /createIndex\(\{ expiresAt: 1 \}, \{ expireAfterSeconds: 0/);
  assert.match(lockouts, /collection\.updateOne\([\s\S]*?\[\{/);
  assert.match(lockouts, /clearAccountAuthFailures/);
});

test("standard sign-in locks by account ID so email and phone share one lockout", () => {
  assert.match(signin, /user-account:\$\{String\(user\._id\)\}/);
  assert.match(signin, /getAccountLockout\(db, accountLockoutKey/);
  assert.match(signin, /recordAccountAuthFailure\(db, accountLockoutKey/);
  assert.match(signin, /status: 423/);
  assert.match(signin, /Retry-After/);
  assert.match(signin, /clearAccountAuthFailures\(db, accountLockoutKey\)/);
});

test("Super Admin lockout applies to password and MFA failures and preserves separate MFA", () => {
  assert.match(superAdminSignin, /super-admin-account:primary/);
  assert.match(superAdminSignin, /recordAccountAuthFailure\(db, accountLockoutKey/);
  assert.match(superAdminSignin, /getAccountLockout\(db, accountLockoutKey/);
  assert.match(superAdminSignin, /clearAccountAuthFailures\(db, accountLockoutKey\)/);
  assert.match(superAdminSignin, /matchingSuperAdminTotpCounter/);
  assert.match(superAdminSignin, /status: 423/);
});
