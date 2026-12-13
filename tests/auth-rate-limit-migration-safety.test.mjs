import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const runtimePath = new URL("../src/lib/auth-rate-limits.ts", import.meta.url);
const migrationPath = new URL("../scripts/migrate-auth-rate-limit-indexes.mjs", import.meta.url);

test("auth rate-limit request path performs no index repair or collection-wide cleanup", async () => {
  const source = await readFile(runtimePath, "utf8");
  assert.doesNotMatch(source, /\.createIndex\s*\(/);
  assert.doesNotMatch(source, /\.dropIndex\s*\(/);
  assert.doesNotMatch(source, /\.aggregate\s*\(/);
  assert.doesNotMatch(source, /\.deleteMany\s*\(/);
  assert.doesNotMatch(source, /\.updateOne\s*\(/);
  assert.match(source, /Run the guarded auth rate-limit migration before serving traffic/);
});

test("auth rate-limit index migration defaults to dry-run and blocks production apply", async () => {
  const source = await readFile(migrationPath, "utf8");
  assert.match(source, /if\s*\(!apply\)/);
  assert.match(source, /target !== "staging"/);
  assert.match(source, /Production migrations are deliberately blocked/);
  assert.match(source, /--confirm-database/);
  assert.match(source, /--confirm-host/);
  assert.match(source, /confirmedHost !== actualHost/);
  assert.match(source, /No writes were changed|no documents or indexes were changed/i);
});
