import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("security surveillance API requires recent MFA, avoids caching, and validates server-side pagination/filtering", async () => {
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /Cache-Control/);
  assert.match(route, /DEFAULT_PAGE_SIZE = 100/);
  assert.match(route, /MAX_PAGE_SIZE = 250/);
  assert.match(route, /countDocuments\(eventFilter\)/);
  assert.match(route, /\.skip\(skip\)\.limit\(pageSize\)/);
  assert.match(route, /eventType/);
  assert.match(route, /escapeRegex\(search\)/);
  assert.match(route, /MAX_PAGE_SKIP/);
});

test("repeated Super Admin network rate-limit events are deduplicated", async () => {
  const adminSignin = await read("../src/app/api/super-admin/auth/signin/route.ts");
  const tracker = await read("../src/lib/security-event-tracker.ts");
  assert.match(adminSignin, /type: "super_admin\.rate_limited"[\s\S]*?dedupeWindowMs: WINDOW_MS/);
  assert.match(adminSignin, /actorIdentifier: "network"/);
  assert.match(tracker, /type === "super_admin\.rate_limited"/);
  assert.match(tracker, /type === "auth\.rate_limited" && input\.details\?\.networkLimitExceeded === true/);
  assert.match(tracker, /createIndex\([\s\S]*?unique: true, sparse: true, name: "uniq_security_event_dedupe_key"/);
  assert.match(tracker, /if \(dedupeKey && error[\s\S]*?code === 11000\) return/);
  assert.match(tracker, /expireAfterSeconds: 90 \* 24 \* 60 \* 60/);
});

test("lockout threshold attempts are counted as failed sign-ins; MFA failures are included in dashboard metric", async () => {
  const signin = await read("../src/app/api/auth/signin/route.ts");
  const adminSignin = await read("../src/app/api/super-admin/auth/signin/route.ts");
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(signin, /type: "auth\.login_failed"[\s\S]*?lockoutTriggered: true/);
  assert.match(route, /\{ type: \{ \$regex: "mfa_failed\$" \} \}/);
  assert.match(route, /lockedAccountEvents/);
  assert.match(adminSignin, /type: "super_admin\.mfa_failed"/);
});

test("known-account failed and successful sign-ins use the same immutable account identifier", async () => {
  const signin = await read("../src/app/api/auth/signin/route.ts");
  assert.match(signin, /actorIdentifier: user \? String\(user\._id\) : \(email \|\| phone\), httpStatus: 401/);
  assert.match(signin, /actorIdentifier: user \? String\(user\._id\) : \(email \|\| phone\), httpStatus: 423/);
  assert.match(signin, /actorIdentifier: String\(user\._id\), httpStatus: 200/);
});

test("authentication routes record expected failed, rate-limited, MFA and successful events", async () => {
  const signin = await read("../src/app/api/auth/signin/route.ts");
  const adminSignin = await read("../src/app/api/super-admin/auth/signin/route.ts");
  assert.match(signin, /auth\.login_failed/);
  assert.match(signin, /auth\.rate_limited/);
  assert.match(signin, /auth\.login_success/);
  assert.match(adminSignin, /super_admin\.login_failed/);
  assert.match(adminSignin, /super_admin\.mfa_failed/);
  assert.match(adminSignin, /super_admin\.login_success/);
});

test("security telemetry pseudonymizes identifiers and avoids credential material", async () => {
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


test("security response controls validate recent MFA, body size, source events and explicit session-revocation confirmation", async () => {
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(route, /export async function POST\(request: Request\)/);
  assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /rawBody\.length > 4000/);
  assert.match(route, /Cross-origin security actions are not allowed/);
  assert.match(route, /collection<SecurityEvent>\("security_events"\)\.findOne/);
  assert.match(route, /sourceId: \{ \$in: eventIds \}/);
  assert.match(route, /REVOKE_ALL_SUPER_ADMIN_SESSIONS/);
  assert.match(route, /security_surveillance\.all_super_admin_sessions_revoked/);
});

test("surveillance UI exposes review and emergency session revocation controls", async () => {
  const ui = await read("../src/components/SecuritySurveillanceCentre.tsx");
  assert.match(ui, /Record review/);
  assert.match(ui, /reviewStatus: "open" \| "reviewed"/);
  assert.match(ui, /Revoke all Super Admin sessions/);
  assert.match(ui, /REVOKE_ALL_SUPER_ADMIN_SESSIONS/);
});


test("review note sanitization strips only actual carriage returns, newlines and tabs", async () => {
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(route, /body\.note\.replace\(\/\[\\r\\n\\t\]\/g, " "\)/);
  assert.doesNotMatch(route, /body\.note\.replace\(\/\[\\\\r\\\\n\\\\t\]\/g/);
});

test("origin validation prefers configured public app origin and only trusts forwarded host with the edge verification secret", async () => {
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(route, /process\.env\.NEXT_PUBLIC_APP_URL/);
  assert.match(route, /process\\.env\\.ORIGIN_VERIFY_SECRET/);
  assert.match(route, /suppliedOriginVerifySecret === originVerifySecret/);
  assert.match(route, /request\.headers\.get\("x-kejetia-origin-verify"\)/);
  assert.doesNotMatch(route, /request\.headers\.get\("x-origin-verify-secret"\)/);
  assert.match(route, /"kejetiaonlinemall\.com", "www\.kejetiaonlinemall\.com"/);
  assert.match(route, /allowedOrigins\.has\(requestOrigin\)/);
  assert.match(route, /x-forwarded-host/);
  assert.match(route, /x-forwarded-proto/);
  assert.match(route, /requestOrigin !== allowedOrigin/);
});
