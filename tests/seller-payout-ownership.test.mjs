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
  assert.match(payoutRoute, /enteredName === expectedName/);
  assert.match(payoutRoute, /resolvedNameNormalized === expectedName/);
  assert.match(payoutRoute, /lastVerificationResult: "registered_identity_name_mismatch"/);
  assert.match(payoutRoute, /status: "verified",\s+verificationProvider: "paystack"/);
  assert.match(payoutRoute, /PAYOUT_ACCOUNT_CHANGED_DURING_VERIFICATION/);
});

test("bank ownership verification requires the resolved account number to match the submitted destination", () => {
  assert.match(payoutRoute, /resolvedAccountNumber/);
  assert.match(payoutRoute, /resolvedAccountNumber !== requestedAccountNumber/);
  assert.ok(payoutRoute.includes('String(providerResult.data.account_number).replace(/\\D/g, "")'));
  assert.ok(payoutRoute.includes('accountNumber.replace(/\\D/g, "")'));
  assert.match(payoutRoute, /provider_account_number_mismatch/);
});

test("verification attempts are throttled and sensitive account numbers are not returned", () => {
  assert.match(payoutRoute, /lastVerificationAttemptAt/);
  assert.match(payoutRoute, /Retry-After": "60"/);
  assert.match(payoutRoute, /accountNumberLast4/);
  assert.doesNotMatch(payoutRoute, /accountNumber:\s*accountNumber\s*,\s*status:\s*"verified"/);
});

test("seller interface explains direct customer payments and separates Kejetia platform charges", () => {
  assert.match(payoutPage, /Customers pay you directly/);
  assert.match(payoutPage, /confirm payment yourself/i);
  assert.match(payoutPage, /Payments to Kejetia are separate/);
  assert.match(payoutPage, /vendor subscriptions and paid promotions/i);
  assert.doesNotMatch(payoutPage, /Verify bank account ownership|eligible for settlement review|held pending delivery/i);
});

test("bank verification derives expected identity from the approved seller profile", () => {
  assert.match(payoutRoute, /collection\("seller_profiles"\)\.findOne/);
  assert.match(payoutRoute, /sellerProfile\.status !== "approved"/);
  assert.match(payoutRoute, /ownershipType === "company"/);
  assert.match(payoutRoute, /sellerProfile\.companyName/);
  assert.match(payoutRoute, /sellerProfile\.legalFirstName, sellerProfile\.legalSurname/);
  assert.match(payoutRoute, /const expectedName = normalizeAccountName\(registeredIdentityName\)/);
  assert.match(payoutRoute, /enteredName === expectedName/);
  assert.match(payoutRoute, /resolvedNameNormalized === expectedName/);
  assert.match(payoutRoute, /registered_identity_name_mismatch/);
});

test("missing approved identity or registered company name fails closed", () => {
  assert.match(payoutRoute, /approved seller identity record could not be confirmed/);
  assert.match(payoutRoute, /registered legal or company name is incomplete/);
  assert.match(payoutRoute, /status: 409, headers: NO_STORE/);
});
