import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const payoutRoute = read("../src/app/api/seller/payout-account/route.ts");
const payoutPage = read("../src/app/seller/payouts/page.tsx");

test("bank account ownership verification is authenticated and restricted to approved sellers", () => {
  assert.match(payoutRoute, /export async function POST\(\)/);
  assert.match(payoutRoute, /if \(!user\).*401/s);
  assert.match(payoutRoute, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
});

test("Paystack bank resolution uses server-side credentials and a bounded request", () => {
  assert.match(payoutRoute, /https:\/\/api\.paystack\.co\/bank\/resolve/);
  assert.match(payoutRoute, /Authorization: `Bearer \\?\$\{secret\}`/);
  assert.match(payoutRoute, /url\.searchParams\.set\("account_number", accountNumber\)/);
  assert.match(payoutRoute, /url\.searchParams\.set\("bank_code", bankCode\)/);
  assert.match(payoutRoute, /AbortSignal\.timeout\(8000\)/);
});

test("account becomes verified only when normalized Paystack and seller names match", () => {
  assert.match(payoutRoute, /normalizeAccountName\(resolvedName\) === normalizeAccountName\(accountHolderName\)/);
  assert.match(payoutRoute, /lastVerificationResult: "name_mismatch"/);
  assert.match(payoutRoute, /status: "verified",\s+verificationProvider: "paystack"/);
  assert.match(payoutRoute, /PAYOUT_ACCOUNT_CHANGED_DURING_VERIFICATION/);
});

test("verification attempts are throttled and sensitive account numbers are not returned", () => {
  assert.match(payoutRoute, /lastVerificationAttemptAt/);
  assert.match(payoutRoute, /Retry-After": "60"/);
  assert.match(payoutRoute, /accountNumberLast4/);
  assert.doesNotMatch(payoutRoute, /accountNumber:\s*accountNumber\s*,\s*status:\s*"verified"/);
});

test("seller interface offers bank verification and explains Mobile Money remains pending", () => {
  assert.match(payoutPage, /Verify bank account ownership/);
  assert.match(payoutPage, /method: "POST"/);
  assert.match(payoutPage, /Mobile Money ownership is not automatically verified/);
});
