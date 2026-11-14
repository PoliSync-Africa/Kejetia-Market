import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const refundRoute = read("../src/app/api/super-admin/disputes/refund/route.ts");
const disputeRoute = read("../src/app/api/super-admin/disputes/route.ts");
const disputePage = read("../src/app/super-admin/disputes/page.tsx");

test("dispute refund requires a recent-MFA Super Admin and a buyer-resolved dispute", () => {
  assert.match(refundRoute, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(refundRoute, /status: "resolved_buyer"/);
  assert.match(refundRoute, /order\.payment\?\.status !== "paid"/);
  assert.match(refundRoute, /order\.payment\?\.provider !== "paystack"/);
});

test("refund verifies the exact Paystack reference, amount and currency before requesting a refund", () => {
  assert.match(refundRoute, /transaction\/verify/);
  assert.match(refundRoute, /String\(verified\?\.reference \|\| ""\) !== reference/);
  assert.match(refundRoute, /Number\(verified\?\.amount\) !== amount/);
  assert.match(refundRoute, /String\(verified\?\.currency \|\| ""\)\.toUpperCase\(\) !== "GHS"/);
  assert.match(refundRoute, /paystackRequest\("\/refund"/);
  assert.match(refundRoute, /amount, currency: "GHS"/);
});

test("refund initiation is claimed once and uncertain outcomes are held for reconciliation", () => {
  assert.match(refundRoute, /refund: \{ \$exists: false \}/);
  assert.match(refundRoute, /refund\.status: "initiating"/);
  assert.match(refundRoute, /"refund\.status": "pending_reconciliation"/);
  assert.match(refundRoute, /do not retry automatically/i);
  assert.match(refundRoute, /"financial\.sellerPayoutStatus": "held_pending_manual_review"/);
});

test("Super Admin explicitly confirms refund initiation and sees provider status", () => {
  assert.match(disputeRoute, /refundStatus:/);
  assert.match(disputePage, /This is a financial action/);
  assert.match(disputePage, /Initiate full Paystack refund/);
  assert.match(disputePage, /pending_reconciliation/);
  assert.match(disputePage, /do not retry automatically/i);
});
