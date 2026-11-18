import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("workspace menu exposes password, recovery, and device-authenticator controls", () => {
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  assert.match(menu, /href="\/settings\/security"/);
  assert.match(menu, /href="\/settings\/app-lock"/);
  assert.match(menu, /href="\/forgot-password"/);
  assert.match(menu, /Password &amp; sign-in security/);
  assert.match(menu, /Device authenticator &amp; app lock/);
  assert.match(menu, /Password recovery/);
  assert.match(menu, /Password & authenticator verification/);
});

test("account password change verifies the current password and rate-limits attempts", () => {
  const route = read("../src/app/api/account/password/route.ts");
  assert.match(route, /getCurrentUser\(\)/);
  assert.match(route, /verifyPassword\(currentPassword, account\.passwordHash\)/);
  assert.match(route, /hashPassword\(newPassword\)/);
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /PASSWORD_WINDOW_MS/);
  assert.match(route, /newPassword\.length < 8 \|\| newPassword\.length > 128/);
  assert.match(route, /newPassword !== confirmPassword/);
});

test("password change updates the hash and invalidates sessions and reset codes atomically", () => {
  const route = read("../src/app/api/account/password/route.ts");
  assert.match(route, /withTransaction/);
  assert.match(route, /passwordHash: account\.passwordHash/);
  assert.match(route, /deleteMany\(\{ userId: user\._id \}, \{ session \}\)/);
  assert.match(route, /password_reset_codes/);
  assert.match(route, /password_reset_tokens/);
  assert.match(route, /await destroySession\(\)/);
  assert.match(route, /recordSecurityEvent/);
});

test("account security page clearly distinguishes device-local app lock from account MFA", () => {
  const page = read("../src/app/settings/security/page.tsx");
  assert.match(page, /Change account password/);
  assert.match(page, /Update password and sign out everywhere/);
  assert.match(page, /Device authenticator &amp; app lock/);
  assert.match(page, /not account-level two-factor authentication/i);
  assert.match(page, /\/forgot-password/);
  assert.match(page, /\/settings\/app-lock/);
});
