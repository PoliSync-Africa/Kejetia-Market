import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const requestRoute = read("../src/app/api/seller/payout-account/mobile-money/request/route.ts");
const verifyRoute = read("../src/app/api/seller/payout-account/mobile-money/verify/route.ts");
const payoutPage = read("../src/app/seller/payouts/page.tsx");
const payoutRoute = read("../src/app/api/seller/payout-account/route.ts");

test("Mobile Money OTP request is limited to authenticated approved sellers and saved pending destinations", () => {
  assert.match(requestRoute, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.match(requestRoute, /account\.method !== "mobile_money"/);
  assert.match(requestRoute, /account\.status !== "pending_verification"/);
  assert.match(requestRoute, /lastMobileMoneyVerificationAttemptAt/);
  assert.match(requestRoute, /consumeAuthRateLimit/);
});

test("Mobile Money OTP uses a hashed, expiring challenge and sends to the saved number", () => {
  assert.match(requestRoute, /hashSellerPhoneCode\(code\)/);
  assert.match(requestRoute, /expiresAt: new Date\(now\.getTime\(\) \+ 10 \* 60_000\)/);
  assert.match(requestRoute, /sendSellerPhoneVerificationSms\(accountPhone, code, user\.firstName \|\| "", "payout"\)/);
  assert.match(requestRoute, /accountCiphertext: account\.encryptedDetails\.ciphertext/);
});

test("OTP verification is single-use, attempt-limited, and bound to the unchanged destination", () => {
  assert.match(verifyRoute, /attempts: \{ \$lt: 5 \}/);
  assert.match(verifyRoute, /verifiedAt: \{ \$exists: false \}/);
  assert.match(verifyRoute, /"encryptedDetails\.ciphertext": challenge\.accountCiphertext/);
  assert.match(verifyRoute, /PAYOUT_DESTINATION_CHANGED_DURING_VERIFICATION/);
});

test("successful SMS verification never marks wallet ownership as verified", () => {
  assert.match(verifyRoute, /status: "phone_control_verified_pending_ownership"/);
  assert.match(verifyRoute, /phone_control_verified_wallet_ownership_unconfirmed/);
  assert.doesNotMatch(verifyRoute, /status: "verified"/);
  assert.match(payoutPage, /Customers pay you directly/);
  assert.match(payoutPage, /Customer sales proceeds go directly between you and the customer/);
  assert.doesNotMatch(payoutPage, /Wallet ownership is not yet confirmed|Verify bank account ownership|payout destination/);
});

test("replacing a payout destination clears previous phone-control verification", () => {
  assert.match(payoutRoute, /phoneControlVerifiedAt: ""/);
  assert.match(payoutRoute, /ownershipReview: ""/);
  assert.match(payoutRoute, /status: "pending_verification"/);
});
