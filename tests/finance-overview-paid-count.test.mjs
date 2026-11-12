import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(
  new URL("../src/app/api/admin/finance/overview/route.ts", import.meta.url),
  "utf8"
);

test("finance overview includes partially fulfilled orders in the paid-order count", () => {
  const paidCountQuery = route.match(
    /countDocuments\(\{\s*status:\s*\{\s*\$in:\s*\[([^\]]+)\]/
  );

  assert.ok(paidCountQuery, "paid-order status query should exist");
  const statuses = paidCountQuery[1];
  for (const status of [
    "paid",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "partially_fulfilled",
    "delivered"
  ]) {
    assert.match(statuses, new RegExp('"'+status+'"'), `paid-order query should include ${status}`);
  }
});


test("finance overview includes read-only seller payout status aggregates behind recent MFA", () => {
  const page = readFileSync(
    new URL("../src/app/admin/finance/page.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(route.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(route.includes('collection("seller_payouts").aggregate'));
  assert.ok(route.includes('_id: { $ifNull: ["$status", "unknown"] }'));
  assert.ok(route.includes("payoutRecords: payouts.reduce"));
  assert.ok(page.includes("Seller payout oversight"));
  assert.ok(page.includes("Eligibility is not a transfer"));
  assert.ok(page.includes("Paid amount recorded"));
  assert.ok(!page.includes("Initiate payout"));
});
