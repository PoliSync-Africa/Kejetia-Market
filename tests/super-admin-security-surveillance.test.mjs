import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../src/app/api/super-admin/security-surveillance/route.ts", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../src/app/super-admin/page.tsx", import.meta.url), "utf8");
const docs = await readFile(new URL("../docs/super-admin-security-surveillance.md", import.meta.url), "utf8");
const stepUpReturn = await readFile(new URL("../src/lib/super-admin-step-up-return.ts", import.meta.url), "utf8");

test("security surveillance API requires recent MFA and prevents caching", () => {
  assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /Cache-Control.*no-store/);
});
test("security actions are auditable and bounded", () => {
  assert.match(route, /security_surveillance\.event_reviewed/);
  assert.match(route, /security_surveillance\.all_super_admin_sessions_revoked/);
  assert.match(route, /REVOKE_ALL_SUPER_ADMIN_SESSIONS/);
  assert.match(route, /MAX_EVENTS = 100/);
  assert.match(route, /body\.note, 300/);
});
test("dashboard links to security surveillance and docs state monitoring limits", () => {
  assert.match(dashboard, /\/super-admin\/security-surveillance/);
  assert.match(docs, /does not retain source IP or device fingerprints/);
  assert.match(docs, /No automatic account bans, IP blocks/);
});

test("security surveillance is an allowed step-up return destination", () => {
  assert.match(stepUpReturn, /"\\/super-admin\\/security-surveillance"/);
});
