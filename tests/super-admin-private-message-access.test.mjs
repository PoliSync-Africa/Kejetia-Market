import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const routePath = new URL("../src/app/api/super-admin/accounts/[id]/messages/route.ts", import.meta.url);

test("private message inspection is a separate read-only Super Admin route", () => {
  assert.ok(existsSync(routePath), "expected privileged account message route");
  const route = readFileSync(routePath, "utf8");
  assert.match(route, /getCurrentSuperAdmin\(\{\s*requireRecentMfa:\s*true\s*\}\)/);
  assert.match(route, /seller_conversations/);
  assert.match(route, /seller_messages/);
  assert.match(route, /participantIds/);
  assert.match(route, /admin_private_record_access_log/);
  assert.match(route, /Cache-Control.*no-store|NO_STORE/);
});

test("privileged message inspection requires a reason and never changes participant read state", () => {
  assert.ok(existsSync(routePath), "expected privileged account message route");
  const route = readFileSync(routePath, "utf8");
  assert.match(route, /reason/);
  assert.match(route, /private_record_viewed/);
  assert.doesNotMatch(route, /updateMany\s*\(/);
  assert.doesNotMatch(route, /readAt\s*:/);
});

test("message access fails closed if the access audit record cannot be persisted", () => {
  assert.ok(existsSync(routePath), "expected privileged account message route");
  const route = readFileSync(routePath, "utf8");
  assert.match(route, /admin_private_record_access_log/);
  assert.match(route, /status:\s*503/);
  assert.match(route, /catch/);
});
