import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isAllowedSuperAdminStepUpReturnPath } from "../src/lib/super-admin-step-up-return.ts";

const stepUpPage = await readFile(new URL("../src/app/super-admin/step-up/page.tsx", import.meta.url), "utf8");
const deliveryPage = await readFile(new URL("../src/app/super-admin/delivery-tracking/page.tsx", import.meta.url), "utf8");
const payoutPage = await readFile(new URL("../src/app/super-admin/payout-verification/page.tsx", import.meta.url), "utf8");
const expiryReviewPage = await readFile(new URL("../src/app/super-admin/payment-expiry-review/page.tsx", import.meta.url), "utf8");

test("MFA step-up allows only the explicitly protected Super Admin workspace destinations", () => {
  assert.equal(isAllowedSuperAdminStepUpReturnPath("/super-admin/delivery-tracking"), true);
  assert.equal(isAllowedSuperAdminStepUpReturnPath("/super-admin/payout-verification"), true);
  assert.equal(isAllowedSuperAdminStepUpReturnPath("/super-admin/payment-expiry-review"), true);

  for (const path of [
    "/super-admin",
    "/super-admin/disputes",
    "/admin/staff",
    "/super-admin/step-up?next=https://evil.example",
    "//evil.example",
    "/\\\\evil.example",
    "https://evil.example",
    "",
  ]) {
    assert.equal(isAllowedSuperAdminStepUpReturnPath(path), false, `must reject return path: ${path}`);
  }
});

test("successful MFA navigates to a safe target and falls back to the dashboard otherwise", () => {
  assert.match(stepUpPage, /new URLSearchParams\(window\.location\.search\)\.get\("next"\)/);
  assert.match(stepUpPage, /!requestedPath\.startsWith\("\/\/"\)/);
  assert.match(stepUpPage, /isAllowedSuperAdminStepUpReturnPath\(requestedPath\)/);
  assert.match(stepUpPage, /: "\/super-admin"/);
  assert.match(stepUpPage, /router\.replace\(safePath\)/);
  assert.doesNotMatch(stepUpPage, /router\.refresh\(\)/);
});

test("protected page guards preserve their destination when requiring fresh MFA", () => {
  assert.match(deliveryPage, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fdelivery-tracking"\)/);
  assert.match(payoutPage, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fpayout-verification"\)/);
  assert.match(expiryReviewPage, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fpayment-expiry-review"\)/);
});
