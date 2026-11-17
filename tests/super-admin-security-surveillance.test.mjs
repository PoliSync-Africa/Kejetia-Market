import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isAllowedSecuritySurveillanceOrigin, resolveSecuritySurveillanceOrigins } from "../src/lib/security-surveillance-origin.mjs";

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

test("surveillance route delegates origin checks to the tested resolver and reads the Cloudflare header", async () => {
  const route = await read("../src/app/api/super-admin/security-surveillance/route.ts");
  assert.match(route, /resolveSecuritySurveillanceOrigins/);
  assert.match(route, /request\.headers\.get\("x-kejetia-origin-verify"\)/);
  assert.doesNotMatch(route, /request\.headers\.get\("x-origin-verify-secret"\)/);
  assert.match(route, /if \(!requestOrigin\)/);
  assert.match(route, /isAllowedSecuritySurveillanceOrigin\(requestOrigin, allowedOrigins\)/);
});

const validEdge = {
  requestUrl: "https://kejetia-market.onrender.com/api/super-admin/security-surveillance",
  configuredAppUrl: "https://kejetiaonlinemall.com",
  originVerifySecret: "test-edge-secret",
  suppliedOriginVerifySecret: "test-edge-secret",
  forwardedProto: "https"
};

test("both apex and www origins are accepted when forwarded origin verification is valid", () => {
  for (const host of ["kejetiaonlinemall.com", "www.kejetiaonlinemall.com"]) {
    const result = resolveSecuritySurveillanceOrigins({ ...validEdge, forwardedHost: host });
    assert.equal(result.invalidConfiguration, false);
    assert.equal(result.allowedOrigins.has(`https://${host}`), true);
  }
});

test("configured origin remains allowed alongside a valid alternate forwarded origin", () => {
  const result = resolveSecuritySurveillanceOrigins({
    ...validEdge,
    forwardedHost: "www.kejetiaonlinemall.com"
  });
  assert.equal(result.allowedOrigins.has("https://kejetiaonlinemall.com"), true);
  assert.equal(result.allowedOrigins.has("https://www.kejetiaonlinemall.com"), true);
});

test("wrong or missing edge secret cannot authorize an alternate forwarded origin", () => {
  for (const suppliedOriginVerifySecret of ["wrong-secret", null]) {
    const result = resolveSecuritySurveillanceOrigins({
      ...validEdge,
      suppliedOriginVerifySecret,
      forwardedHost: "www.kejetiaonlinemall.com"
    });
    assert.equal(result.allowedOrigins.has("https://www.kejetiaonlinemall.com"), false);
    assert.equal(result.allowedOrigins.has("https://kejetiaonlinemall.com"), true);
  }
});

test("unsupported forwarded host is rejected even when the edge secret matches", () => {
  const result = resolveSecuritySurveillanceOrigins({
    ...validEdge,
    forwardedHost: "attacker.example"
  });
  assert.equal(result.allowedOrigins.has("https://attacker.example"), false);
  assert.equal(result.allowedOrigins.has("https://kejetiaonlinemall.com"), true);
});

test("forwarded HTTP protocol is not trusted", () => {
  const result = resolveSecuritySurveillanceOrigins({
    ...validEdge,
    forwardedHost: "www.kejetiaonlinemall.com",
    forwardedProto: "http"
  });
  assert.equal(result.allowedOrigins.has("https://www.kejetiaonlinemall.com"), false);
});

test("invalid configured app URL is reported as a configuration error", () => {
  const result = resolveSecuritySurveillanceOrigins({
    ...validEdge,
    configuredAppUrl: "not a valid URL",
    forwardedHost: "www.kejetiaonlinemall.com"
  });
  assert.equal(result.invalidConfiguration, true);
  assert.equal(result.allowedOrigins.size, 0);
});

test("request URL origin is only the fallback when no configured or verified origin exists", () => {
  const result = resolveSecuritySurveillanceOrigins({
    requestUrl: "https://kejetia-market.onrender.com/api/super-admin/security-surveillance"
  });
  assert.deepEqual([...result.allowedOrigins], ["https://kejetia-market.onrender.com"]);
});


const allowedSurveillanceOrigins = new Set([
  "https://kejetiaonlinemall.com",
  "https://www.kejetiaonlinemall.com"
]);

test("state-changing surveillance origin validation rejects missing or malformed Origin headers", () => {
  for (const requestOrigin of [null, undefined, "", "not-a-url", "null"]) {
    assert.equal(
      isAllowedSecuritySurveillanceOrigin(requestOrigin, allowedSurveillanceOrigins),
      false,
      `expected ${String(requestOrigin)} to be rejected`
    );
  }
});

test("state-changing surveillance origin validation accepts only exact canonical allowlisted origins", () => {
  assert.equal(isAllowedSecuritySurveillanceOrigin("https://kejetiaonlinemall.com", allowedSurveillanceOrigins), true);
  assert.equal(isAllowedSecuritySurveillanceOrigin("https://www.kejetiaonlinemall.com", allowedSurveillanceOrigins), true);
  for (const requestOrigin of [
    "https://kejetiaonlinemall.com.attacker.example",
    "https://kejetiaonlinemall.com/path",
    "https://kejetiaonlinemall.com:443",
    "http://kejetiaonlinemall.com",
    "https://attacker.example"
  ]) {
    assert.equal(
      isAllowedSecuritySurveillanceOrigin(requestOrigin, allowedSurveillanceOrigins),
      false,
      `expected ${requestOrigin} to be rejected`
    );
  }
});


test("manual refresh and successful response actions trigger security telemetry reloads", async () => {
  const ui = await read("../src/components/SecuritySurveillanceCentre.tsx");
  assert.match(ui, /const \[refreshNonce, setRefreshNonce\] = useState\(0\)/);
  assert.match(ui, /useEffect\(\(\) => \{ void load\(\); \}, \[load, refreshNonce\]\)/);
  assert.match(ui, /setRefreshNonce\(value => value \+ 1\)/);
});
