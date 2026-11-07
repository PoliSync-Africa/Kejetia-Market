import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const resetPasswordRoute = read("../src/app/api/auth/reset-password/route.ts");
const forgotPasswordRoute = read("../src/app/api/auth/forgot-password/route.ts");
const resetPasswordPage = read("../src/app/reset-password/page.tsx");

function extractValidationPattern(source, field) {
  const match = source.match(new RegExp("!\\/([^/\\n]+)\\/\\.test\\(" + field + "\\)"));
  assert.ok(match, `Expected to find the ${field} validation pattern in the reset-password API.`);
  return new RegExp(match[1]);
}

test("password recovery API accepts standard email addresses and exactly six numeric digits", () => {
  const emailPattern = extractValidationPattern(resetPasswordRoute, "email");
  const codePattern = extractValidationPattern(resetPasswordRoute, "code");

  for (const email of ["daniel@example.com", "user.name+tag@sub.example.org"]) {
    assert.equal(emailPattern.test(email), true, `Expected valid email: ${email}`);
  }
  for (const email of ["", "not-an-email", "missing@domain", "two@@example.com", "user name@example.com"]) {
    assert.equal(emailPattern.test(email), false, `Expected invalid email: ${email}`);
  }

  for (const code of ["000000", "123456", "999999"]) {
    assert.equal(codePattern.test(code), true, `Expected valid six-digit code: ${code}`);
  }
  for (const code of ["", "12345", "1234567", "12a456", "１２３４５６", " 12345"]) {
    assert.equal(codePattern.test(code), false, `Expected invalid recovery code: ${code}`);
  }
});

test("reset-password form exposes required email and six-digit code inputs", () => {
  const emailInputLine = resetPasswordPage.split("\n").find(line => line.includes('type="email"'));
  assert.ok(emailInputLine, "Expected an email input in the reset-password form.");
  assert.match(emailInputLine, /\brequired\b/);
  assert.match(resetPasswordPage, /inputMode="numeric"/);
  assert.match(resetPasswordPage, /pattern="\[0-9\]\{6\}"/);
  assert.match(resetPasswordPage, /minLength=\{6\} maxLength=\{6\}/);
  assert.match(resetPasswordPage, /value=\{code\} onChange=\{event => setCode\(event\.target\.value\.replace\(\/\\D\/g, ""\)\.slice\(0, 6\)\)\}/);
});

test("password reset API enforces the supported password length and one-time code consumption", () => {
  assert.match(resetPasswordRoute, /password\.length < 8 \|\| password\.length > 128/);
  assert.match(resetPasswordRoute, /deleteOne\(\{ _id: record\._id, codeHash, expiresAt: \{ \$gt: now \} \}\)/);
  assert.match(resetPasswordRoute, /if \(!consumed\.deletedCount\)/);
});


test("password recovery fails closed in production when a trusted client IP is unavailable", () => {
  const trustedIpCheck = forgotPasswordRoute.indexOf('if (process.env.NODE_ENV === "production" && !trustedIp)');
  const databaseAccess = forgotPasswordRoute.indexOf("const db = await getDatabase()");
  assert.ok(trustedIpCheck >= 0, "password recovery must reject requests without a trusted client IP in production");
  assert.ok(databaseAccess > trustedIpCheck, "the fail-closed IP check must run before database access");
  assert.match(forgotPasswordRoute, /const clientIp = trustedIp \\|\\| "development"/);
  assert.match(forgotPasswordRoute, /"Retry-After": "60"/);
});
