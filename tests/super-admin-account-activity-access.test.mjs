import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("sensitive account activity reads require recent MFA and fail closed on access-log failure", async () => {
  const source = await readFile(new URL("../src/app/api/super-admin/accounts/activity/route.ts", import.meta.url), "utf8");
  assert.match(source, /getCurrentSuperAdmin\(\{\s*requireRecentMfa:\s*true\s*\}\)/);
  assert.match(source, /collection\("super_admin_access_log"\)\.insertOne/);
  assert.ok(
    source.indexOf('collection("super_admin_access_log").insertOne') < source.indexOf("const [sessions, activeSessions"),
    "access must be recorded before private activity queries begin"
  );
  assert.ok(
    source.indexOf('collection("super_admin_access_log").insertOne') < source.indexOf('const account = await db.collection("users").findOne'),
    "the access attempt must be recorded before any private account record is queried"
  );
  assert.match(source, /super_admin_account_activity_viewed/);
  assert.match(source, /status:\s*503/);
  assert.match(source, /const NO_STORE = \{\s*"Cache-Control":\s*"no-store"\s*\}/);
  assert.doesNotMatch(source, /collection\("admin_audit_log"\)\.insertOne\(\{[^}]*account_activity_viewed/s);
});
