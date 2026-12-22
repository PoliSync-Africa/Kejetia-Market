import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("sensitive account activity reads require recent MFA and fail closed on access-log failure", async () => {
  const source = await readFile(new URL("../src/app/api/super-admin/accounts/activity/route.ts", import.meta.url), "utf8");
  assert.match(source, /getCurrentSuperAdmin\(\{\s*requireRecentMfa:\s*true\s*\}\)/);
  assert.match(source, /collection\("admin_audit_access_log"\)\.insertOne/);
  assert.ok(
    source.indexOf('collection("admin_audit_access_log").insertOne') < source.indexOf("const [\n    sessions,"),
    "access must be recorded before private activity queries begin"
  );
  assert.ok(
    source.indexOf('collection("admin_audit_access_log").insertOne') < source.indexOf('const account = await db.collection("users").findOne'),
    "the access attempt must be recorded before any private account record is queried"
  );
  assert.match(source, /super_admin_account_activity_viewed/);
  assert.match(source, /status:\s*503/);
  assert.match(source, /collection\("seller_messages"\)\.find/);
  assert.match(source, /collection\("notifications"\)\.find/);
  assert.match(source, /kind: sentByAccount \? "message sent" : "message received"/);
  assert.match(source, /kind:\s*"notification"/);
  assert.match(source, /projection:\s*\{\s*senderId:\s*1,\s*recipientId:\s*1,\s*createdAt:\s*1,\s*readAt:\s*1\s*\}/);
  assert.doesNotMatch(source, /projection:\s*\{[^}]*text:\s*1/s, "message bodies must not be fetched for the activity timeline");
  assert.match(source, /projection:\s*\{\s*type:\s*1,\s*title:\s*1,\s*read:\s*1,\s*readAt:\s*1,\s*createdAt:\s*1\s*\}/, "notification queries must fetch only metadata used in the timeline");
  assert.doesNotMatch(source, /projection:\s*\{[^}]*message:\s*1/s, "notification bodies must not be fetched for the activity timeline");
  assert.match(source, /String\(item\.title \|\| item\.type \|\| "Notification"\)/, "timeline must use notification title/type rather than private notification body");
  assert.match(source, /const NO_STORE = \{\s*"Cache-Control":\s*"no-store"\s*\}/);
  assert.doesNotMatch(source, /collection\("admin_audit_log"\)\.insertOne\(\{[^}]*account_activity_viewed/s);
});
