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
