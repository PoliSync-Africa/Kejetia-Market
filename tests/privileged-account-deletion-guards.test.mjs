import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const lifecyclePath = new URL("../src/app/api/account/lifecycle/route.ts", import.meta.url);
const purgePath = new URL("../src/app/api/cron/purge-scheduled-account-deletions/route.ts", import.meta.url);

test("marketplace account lifecycle rejects staff and privileged/unknown roles", async () => {
  const source = await readFile(lifecyclePath, "utf8");
  assert.match(source, /!\["buyer",\s*"seller"\]\.includes\(user\.role\)/);
  assert.match(source, /This account type cannot be deactivated or deleted through marketplace account settings/);
  assert.ok(source.indexOf('!["buyer", "seller"].includes(user.role)') < source.indexOf("deletionRequestedAt: now"));
});

test("scheduled deletion selects only buyer and seller accounts", async () => {
  const source = await readFile(purgePath, "utf8");
  assert.match(source, /role:\s*\{\s*\$in:\s*\["buyer",\s*"seller"\]\s*\}/);
  assert.match(source, /Privileged and legacy administrator roles are excluded at selection time/);
});

test("scheduled deletion rechecks role atomically before anonymizing", async () => {
  const source = await readFile(purgePath, "utf8");
  assert.match(source, /\{\s*_id:\s*user\._id,\s*role:\s*\{\s*\$in:\s*\["buyer",\s*"seller"\]\s*\},\s*deletionRequestedAt:/);
  assert.match(source, /role:\s*"buyer"/);
});
