import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const auth = read("../src/lib/auth.ts");
const signin = read("../src/app/api/auth/signin/route.ts");
const rateLimits = read("../src/lib/auth-rate-limits.ts");

test("authenticated requests throttle last-seen writes instead of writing on every request", () => {
  assert.match(auth, /SESSION_ACTIVITY_WRITE_INTERVAL_MS\s*=\s*5\s*\*\s*60\s*\*\s*1000/);
  assert.match(auth, /session\.lastSeenAt/);
  assert.match(auth, /activityCutoff/);
  assert.match(auth, /lastSeenAt:\s*\{\s*\$lt:/);
  assert.match(auth, /lastSeenAt:\s*\{\s*\$exists:\s*false\s*\}/);
});

test("shared sign-in rate limiting atomically returns the updated counter", () => {
  assert.match(rateLimits, /findOneAndUpdate\(/);
  assert.match(rateLimits, /returnDocument:\s*"after"/);
  assert.doesNotMatch(rateLimits, /await limits\.updateOne\([\s\S]*?await limits\.findOne\(\{ key \}/);
  assert.match(signin, /consumeAuthRateLimit/);
});

test("identifier and trusted-network limits are checked concurrently without bypassing either limit", () => {
  assert.match(signin, /Promise\.all\(/);
  assert.match(signin, /consumeAuthRateLimit\(db, identifierKey, 10, SIGNIN_WINDOW_MS, now\)/);
  assert.match(signin, /consumeAuthRateLimit\(db, createHash\("sha256"\)\.update\(/);
  assert.match(signin, /if \(!identifierAllowed \|\| !ipAllowed\)/);
});

test("load test requires staging and guards extreme virtual-user counts", () => {
  const load = read("../tests/load/kejetia-auth-load.js");
  assert.match(load, /Set BASE_URL to a dedicated staging environment/);
  assert.match(load, /Production hostnames are prohibited/);
  assert.match(load, /ALLOW_EXTREME_LOAD_TEST !== "YES"/);
  assert.match(load, /AUTH_USERS_FILE/);
  assert.match(load, /dedicated staging auth users/);
  assert.match(load, /authenticated-session/);
});
