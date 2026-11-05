import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(
  new URL("../src/app/api/payments/paystack/initialize/route.ts", import.meta.url),
  "utf8"
);

test("Paystack initialization claims an order atomically before contacting the provider", () => {
  const claimIndex = route.indexOf('const claim = await db.collection("orders").updateOne(');
  const claimGuardIndex = route.indexOf("if (claim.modifiedCount !== 1)", claimIndex);
  const providerCallIndex = route.indexOf('fetch("https://api.paystack.co/transaction/initialize"', claimIndex);

  assert.notEqual(claimIndex, -1, "an atomic MongoDB claim must exist");
  assert.notEqual(claimGuardIndex, -1, "a failed claim must stop initialization");
  assert.notEqual(providerCallIndex, -1, "the Paystack initialization request must exist");
  assert.ok(claimIndex < claimGuardIndex, "claim result must be checked after claiming");
  assert.ok(claimGuardIndex < providerCallIndex, "Paystack must not be called unless this request wins the claim");

  const claimBlock = route.slice(claimIndex, claimGuardIndex);
  assert.match(claimBlock, /status:\s*"pending_payment"/);
  assert.match(claimBlock, /"payment\.status":\s*\{\s*\$ne:\s*"paid"\s*\}/);
  assert.match(claimBlock, /"payment\.reference":\s*\{\s*\$exists:\s*false\s*\}/);
  assert.match(claimBlock, /"payment\.reference":\s*null/);
  assert.match(claimBlock, /"payment\.reference":\s*""/);
  assert.match(claimBlock, /"payment\.reference":\s*reference/);
});

test("a losing concurrent initialization request returns conflict without starting a second charge", () => {
  const guard = route.indexOf("if (claim.modifiedCount !== 1)");
  const providerCall = route.indexOf('fetch("https://api.paystack.co/transaction/initialize"');

  assert.notEqual(guard, -1);
  assert.notEqual(providerCall, -1);
  const guardBlock = route.slice(guard, providerCall);
  assert.match(guardBlock, /status:\s*409/);
  assert.match(guardBlock, /already in progress|session already exists/i);
  assert.doesNotMatch(guardBlock, /fetch\(/);
});
