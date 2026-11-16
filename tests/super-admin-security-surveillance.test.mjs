import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("security surveillance API requires recent MFA and avoids caching", async () => {
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /Cache-Control/);
  assert.match(route, /MAX_EVENTS = 500/);
});

test("authentication routes record failed and successful security events", async () => {
  const signin = await read("../src/app/api/auth/signin/route.ts");
  const adminSignin = await read("../src/app/api/super-admin/auth/signin/route.ts");
  assert.match(signin, /auth\.login_failed/);
  assert.match(signin, /auth\.rate_limited/);
  assert.match(signin, /auth\.login_success/);
  assert.match(adminSignin, /super_admin\.login_failed/);
  assert.match(adminSignin, /super_admin\.mfa_failed/);
  assert.match(adminSignin, /super_admin\.login_success/);
});

test("security telemetry pseudonymizes identifiers and sets a retention TTL", async () => {
  const tracker = await read("../src/lib/security-event-tracker.ts");
  assert.match(tracker, /createHmac\("sha256"/);
  assert.match(tracker, /ipFingerprint/);
  assert.match(tracker, /actorFingerprint/);
  assert.match(tracker, /expireAfterSeconds: 90 \* 24 \* 60 \* 60/);
  assert.doesNotMatch(tracker, /password:|otpCode:|sessionToken:/i);
});

test("Super Admin dashboard exposes the security surveillance centre", async () => {
  const page = await read("../src/app/super-admin/page.tsx");
  assert.match(page, /Anti-Hacker Security Surveillance/);
  assert.match(page, /\/super-admin\/security-surveillance/);
});
