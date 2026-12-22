import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const client = readFileSync(new URL("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx", import.meta.url), "utf8");

test("account activity exposes reason-gated private message inspection", () => {
  assert.match(client, /Inspect buyer-vendor messages/);
  assert.match(client, /api\/super-admin\/accounts\/\$\{encodeURIComponent\(id\)\}\/messages/);
  assert.match(client, /method:\s*"POST"/);
  assert.match(client, /access reason|private message inspection reason/i);
});

test("private message inspection displays explicit coverage limits and retained message content", () => {
  assert.match(client, /Shopping AI conversation history/);
  assert.match(client, /message\.text/);
  assert.match(client, /privateMessages/);
});
