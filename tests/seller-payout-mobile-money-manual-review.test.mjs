import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/super-admin/payout-verification/route.ts");
const page = read("../src/app/super-admin/payout-verification/page.tsx");
const panel = read("../src/app/super-admin/payout-verification/PayoutVerificationPanel.tsx");
const dashboard = read("../src/app/super-admin/page.tsx");
const policy = read("../docs/SELLER_PAYOUT_MOBILE_MONEY_VERIFICATION.md");

test("Mobile Money review queue and decisions require recent Super Admin MFA", () => {
  assert.equal((route.match(/getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/g) || []).length, 2);
  assert.match(page, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /Super Admin access with recent MFA is required/);
});

test("only SMS-control-verified Mobile Money accounts are eligible for manual review", () => {
  assert.match(route, /method: "mobile_money",\s+status: REVIEWABLE_STATUS,\s+phoneControlVerifiedAt: \{ \$type: "date" \}/);
  assert.match(route, /const REVIEWABLE_STATUS = "phone_control_verified_pending_ownership"/);
  assert.match(route, /account\.status !==|status: REVIEWABLE_STATUS/);
});

test("only active approved seller accounts enter or pass ownership review", () => {
  assert.match(route, /user\?\.role === "seller" && user\.sellerStatus === "approved" && !user\.disabledAt/);
  assert.match(route, /seller\.role !== "seller" \|\| seller\.sellerStatus !== "approved" \|\| seller\.disabledAt/);
});

test("approval requires independent provider name, saved name, and approved seller identity to match", () => {
  assert.match(route, /verifiedWalletName/);
  assert.match(route, /registeredIdentityNames\(profile\)/);
  assert.match(route, /normalizedObservedName !== normalizedSavedName/);
  assert.match(route, /observedMatchesProfile/);
  assert.match(route, /identityNames\.some\(\(name\) => normalizeAccountName\(name\) === normalizedObservedName\)/);
  assert.match(route, /status: "approved"/);
});

test("review uses an evidence reference and meaningful reason", () => {
  assert.match(route, /evidenceReference\.length < 5/);
  assert.match(route, /reason\.length < 10/);
  assert.match(route, /evidenceReference,/);
  assert.match(route, /reason,/);
});

test("status change and both audit records are written transactionally", () => {
  assert.match(route, /session\.withTransaction/);
  assert.match(route, /status: REVIEWABLE_STATUS,\s+phoneControlVerifiedAt: \{ \$type: "date" \},\s+"encryptedDetails\.ciphertext": account\.encryptedDetails\.ciphertext/);
  assert.match(route, /collection\("seller_payout_account_events"\)\.insertOne\([\s\S]*?\{ session \}\)/);
  assert.match(route, /collection\("admin_audit_log"\)\.insertOne\([\s\S]*?\{ session \}\)/);
  assert.match(route, /"seller_payout_mobile_money_ownership_manually_verified"/);
});

test("name mismatch is audited without approving the destination", () => {
  assert.match(route, /seller_payout_mobile_money_review_name_mismatch/);
  assert.match(route, /outcomeState\.value = "name_mismatch"/);
  assert.match(route, /The provider's wallet-owner name must exactly match/);
  assert.match(route, /nextStatus: account\.status/);
});

test("rejection is recorded as ineligible and does not initiate a transfer", () => {
  assert.match(route, /"verification_rejected"/);
  assert.match(route, /manual_wallet_ownership_rejected/);
  assert.match(route, /No transfer was initiated/);
  assert.match(policy, /does not create a transfer recipient, initiate a transfer/);
});

test("review interface explains the trust boundary and requires evidence", () => {
  assert.match(panel, /SMS confirms control of the phone number, not the wallet/);
  assert.match(panel, /Evidence reference/);
  assert.match(panel, /wallet owner name from provider\/telco record/i);
  assert.match(panel, /Approve ownership/);
  assert.match(panel, /Reject destination/);
  assert.doesNotMatch(dashboard, /href: "\/super-admin\/payout-verification"/, "platform payout review must not be promoted for direct buyer-vendor sales");
});

test("manual review policy documents the evidence and no-transfer boundaries", () => {
  assert.match(policy, /SMS verification confirms that the seller can receive a code/);
  assert.match(policy, /authorized mobile-network or payment-provider channel/);
  assert.match(policy, /Every review decision and name-mismatch attempt is written transactionally/);
  assert.match(policy, /does not create a transfer recipient, initiate a transfer/);
});
