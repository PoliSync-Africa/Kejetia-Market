import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("account governance page is server-gated and links a recent-MFA protected API", () => {
  const page = read("../src/app/super-admin/accounts/page.tsx");
  const client = read("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx");
  const route = read("../src/app/api/super-admin/accounts/route.ts");
  const dashboard = read("../src/app/super-admin/page.tsx");
  assert.ok(page.includes("await getCurrentSuperAdmin()"));
  assert.ok(page.includes('redirect("/super-admin/login")'));
  assert.ok(client.includes('fetch("/api/super-admin/accounts?"'));
  assert.ok(route.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(dashboard.includes('href: "/super-admin/accounts"'));
});

test("account reporting uses persisted marketplace roles and honestly reports untracked guests", () => {
  const route = read("../src/app/api/super-admin/accounts/route.ts");
  const client = read("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx");
  assert.ok(route.includes('users.countDocuments({ role: "seller" })'));
  assert.ok(route.includes('users.countDocuments({ role: "buyer", advertiserAccount: { $ne: true } })'));
  assert.ok(route.includes('users.countDocuments({ advertiserAccount: true })'));
  assert.ok(route.includes("trackingAvailable: false"));
  assert.ok(route.includes("reliable guest total is unavailable"));
  assert.ok(client.includes("Guest visitors"));
  assert.ok(client.includes("Not measured"));
});

test("disciplinary actions validate reasons, protect deletion workflows, revoke sessions and audit changes", () => {
  const route = read("../src/app/api/super-admin/accounts/route.ts");
  assert.ok(route.includes("reason.length < 10"));
  assert.ok(route.includes("disabledByAccountDeletion || target.deletionRequestedAt"));
  assert.ok(route.includes('collection("account_sanctions").insertOne'));
  assert.ok(route.includes('collection("admin_audit_log").insertOne'));
  assert.ok(route.includes('collection("sessions").deleteMany({ userId: targetId }, { session })'));
  assert.ok(route.includes('"accountGovernance.status": "suspended"'));
  assert.ok(route.includes('"accountGovernance.status": { $ne: "suspended" }'));
  assert.ok(route.includes("withTransaction"));
});

test("account governance UI offers warning, suspension, reactivation and pagination", () => {
  const client = read("../src/app/super-admin/accounts/AccountsGovernanceClient.tsx");
  assert.ok(client.includes('act(account, "warn")'));
  assert.ok(client.includes('act(account, "suspend")'));
  assert.ok(client.includes('act(account, "reactivate")'));
  assert.ok(client.includes("Previous"));
  assert.ok(client.includes("Next"));
  assert.ok(client.includes("account.protectedAccount"));
});
