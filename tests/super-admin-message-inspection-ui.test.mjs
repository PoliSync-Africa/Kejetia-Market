import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const client = readFileSync(new URL("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx", import.meta.url), "utf8");

test("account activity exposes reason-gated private message inspection", () => {
  assert.match(client, /Inspect buyer-vendor messages/);
  assert.match(client, /api\/super-admin\/accounts\/"\s*\+\s*encodeURIComponent\(id\)\s*\+\s*"\/messages/);
  assert.match(client, /method:\s*"POST"/);
  assert.match(client, /access reason|private message inspection reason/i);
});

test("private message inspection displays explicit coverage limits and retained message content", () => {
  assert.match(client, /coverage\.note/);
  assert.match(client, /item\.text/);
  assert.match(client, /privateMessages/);
});

test("account activity exposes reason-gated Jobs record inspection and private CV download", () => {
  assert.match(client, /Inspect Jobs records/);
  assert.match(client, /api\/super-admin\/accounts\/"\s*\+\s*encodeURIComponent\(id\)\s*\+\s*"\/jobs/);
  assert.match(client, /Applications and status history/);
  assert.match(client, /Access CV \(audited\)/);
  assert.match(client, /Private CV files/);
  assert.match(client, /file\.deleted \? "Deleted — content unavailable"/);
  assert.match(client, /api\/jobs\/cv\/"\s*\+\s*encodeURIComponent\(fileId\)/);
  assert.match(client, /private Jobs & Careers drafts, applications and profile data/);
});