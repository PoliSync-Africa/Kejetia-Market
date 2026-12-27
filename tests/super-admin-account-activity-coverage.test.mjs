import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("platform account activity exposes source coverage and cursor pagination", () => {
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  const registry = read("../src/lib/super-admin/user-activity-sources.ts");

  assert.ok(route.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(route.includes("sourceCoverage"));
  assert.ok(route.includes("nextCursor"));
  assert.ok(route.includes("cursor"));
  assert.ok(route.includes('collection("admin_private_record_access_log")'));
  assert.ok(route.includes('source: "admin_private_record_access_log"'));
  assert.ok(route.includes('collection("admin_audit_access_log")'));
  assert.ok(route.includes('source: "admin_audit_access_log"'));
  assert.ok(registry.includes('id: "admin_audit_access"'));
  assert.ok(registry.includes("Recorded audit-log views and exports are joined"));
  assert.ok(route.includes("coverageStatus"));
  assert.ok(registry.includes("seller_messages"));
  assert.ok(registry.includes("notifications"));
  assert.ok(registry.includes("admin_private_record_access_log"));
  assert.ok(registry.includes("marketplace_business_events"));
  assert.ok(registry.includes("browser_session_only"));
  assert.ok(registry.includes("release_start"));
});

test("activity coverage registry does not duplicate source IDs or the private-access collection", () => {
  const registry = read("../src/lib/super-admin/user-activity-sources.ts");
  const ids = [...registry.matchAll(/id: "([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "source IDs must be unique");
  assert.equal((registry.match(/collection: "admin_private_record_access_log"/g) || []).length, 1);
});

test("activity pagination can retrieve the requested page size from every source and exposes a load-more control", () => {
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  const client = read("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx");
  assert.ok(route.includes(".limit(requestedPageSize + 1)"));
  assert.ok(route.includes("const hasMore = recorded.length > requestedPageSize"));
  assert.ok(client.includes("Load more activity"));
  assert.ok(client.includes("activity.pagination.nextCursor"));
});

test("Super Admin can discover all platform roles while non-marketplace accounts remain read-only", () => {
  const route = read("../src/app/api/super-admin/accounts/route.ts");
  const client = read("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx");
  assert.ok(route.includes('"staff"'));
  assert.ok(route.includes('"super_admin"'));
  assert.ok(route.includes('const baseFilter: Record<string, unknown> = {};'));
  assert.ok(route.includes('baseFilter.role = { $exists: true, $nin: ["buyer", "seller", "super_admin"] }'));
  assert.ok(route.includes('canGovern: row.role === "buyer" || row.role === "seller"'));
  assert.ok(client.includes('value="staff">Staff accounts'));
  assert.ok(client.includes('value="super_admin">Super Admin accounts'));
  assert.ok(client.includes("account.canGovern ?"));
  assert.ok(client.includes("activity.account.canGovern"));
});

test("account activity distinguishes unavailable history from recorded zero activity", () => {
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  assert.ok(route.includes("historyUnavailable"));
  assert.ok(route.includes("earliestAvailableAt"));
  assert.ok(route.includes("recordedEvents"));
});

test("cursor filtering preserves compound account predicates for messages and audit events", () => {
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  assert.ok(route.includes("function withCursor"));
  assert.ok(route.includes('withCursor({ $or: [{ senderId: { $in: ids } }, { recipientId: { $in: ids } }] }, "createdAt", cursor)'));
  assert.ok(route.includes('withCursor({ $or: [{ actorId: { $in: ids } }, { targetId: { $in: ids } }] }, "createdAt", cursor)'));
  assert.doesNotMatch(route, /\$or:\s*\[\{ senderId:[\\s\\S]*?afterCursor\("createdAt", cursor\)/);
});
test("activity pagination uses the same updatedAt-or-createdAt timestamp as the displayed listing and promotion event", () => {
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  assert.equal((route.match(/__activityAt: \{ \$ifNull: \["\$updatedAt", "\$createdAt"\] \}/g) || []).length, 2);
  assert.equal((route.match(/__activityAt: \{ \$lt: new Date\(cursor\.at\) \}/g) || []).length, 2);
  assert.equal((route.match(/\{ \$sort: \{ __activityAt: -1, _id: -1 \} \}/g) || []).length, 2);
  assert.ok(route.includes('at: iso(item.updatedAt) || iso(item.createdAt)'));
});

test("activity summary totals and last sign-in do not change with the timeline cursor", () => {
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  assert.ok(route.includes('countDocuments({ advertiserUserId: id })'));
  assert.ok(route.includes('countDocuments({ targetId: id })'));
  assert.ok(route.includes('countDocuments({ reporterId: id })'));
  assert.ok(route.includes('countDocuments({ targetAccountId: id })'));
  assert.ok(route.includes('findOne({ userId: id }, { projection: { createdAt: 1 }, sort: { createdAt: -1, _id: -1 } })'));
  assert.ok(route.includes('lastSignIn: iso(latestSignIn?.createdAt) || null'));
  assert.ok(route.includes('promotions: promotionTotal'));
  assert.ok(route.includes('sanctions: sanctionTotal'));
  assert.ok(route.includes('complaintsFiled: complaintsFiledTotal'));
  assert.ok(route.includes('complaintsAbout: complaintsAboutTotal'));
});

test("Jobs & Careers activity is contractually tied to the storefront database, not a separate database", () => {
  const registry = read("../src/lib/super-admin/user-activity-sources.ts");
  const route = read("../src/app/api/super-admin/accounts/activity/route.ts");
  assert.ok(route.includes('import { getDatabase } from "@/lib/mongodb"'));
  assert.ok(route.includes('collection("job_drafts")'));
  assert.ok(route.includes('collection("job_applications")'));
  assert.ok(route.includes('collection("job_careers_payments")'));
  assert.ok(route.includes('collection("job_cv_files")'));
  assert.ok(route.includes('source: "job_applications"'));
  assert.ok(route.includes('source: "job_careers_payments"'));
  assert.ok(route.includes('{ actorId: id }, { applicantId: id }'));
  assert.ok(route.includes("Another account accessed a CV attached to this account"));
  assert.ok(registry.includes('collection: "job_drafts"'));
  assert.ok(registry.includes('collection: "job_applications"'));
  assert.ok(registry.includes('collection: "job_cv_files"'));
  assert.ok(registry.includes('coverageStatus: "partial"'));
  assert.ok(registry.includes("File bytes are not included in the activity timeline"));
});
