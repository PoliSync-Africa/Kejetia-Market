import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const client = readFileSync(new URL("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx", import.meta.url), "utf8");

test("account activity UI shows source-level coverage and missing-history warnings", () => {
  assert.match(client, /activity\.sourceCoverage/);
  assert.match(client, /activity\.historyUnavailable/);
  assert.match(client, /activity\.limitations/);
  assert.match(client, /No recorded activity was found in available sources/);
});
