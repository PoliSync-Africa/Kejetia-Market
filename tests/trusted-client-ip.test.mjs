import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const resolver = read("../src/lib/trusted-client-ip.ts");
const signin = read("../src/app/api/auth/signin/route.ts");
const forgotPassword = read("../src/app/api/auth/forgot-password/route.ts");
const aiLimiter = read("../src/lib/ai-rate-limit.ts");

test("trusted client IP resolver uses the configured proxy boundary, not the leftmost forwarded value", () => {
  assert.match(resolver, /const TRUSTED_PROXY_HOPS = 3/);
  assert.match(resolver, /forwardedFor\.split\(","\)/);
  assert.match(resolver, /addresses\.length - TRUSTED_PROXY_HOPS/);
  assert.match(resolver, /isIP\(candidate\) !== 0/);
  assert.equal(resolver.includes('request.headers.get("x-real-ip")'), false);
  assert.match(resolver, /return null/);
});

test("sign-in, password recovery, and AI rate limits share the trusted IP resolver", () => {
  for (const [name, source] of [
    ["sign-in", signin],
    ["password recovery", forgotPassword],
    ["AI rate limiting", aiLimiter],
  ]) {
    assert.match(source, /getTrustedClientIp\(request\)/, name);
    assert.match(source, /\|\| "unknown"/, name + " must fail closed when IP cannot be resolved");
    assert.doesNotMatch(source, /x-forwarded-for.*split\(","\)\[0\]/, name + " must not trust the leftmost forwarded value");
    assert.doesNotMatch(source, /headers\.get\("x-real-ip"\)/, name + " must not trust X-Real-IP directly");
  }
});

test("unknown or malformed proxy chains cannot disable IP rate limiting", () => {
  assert.match(signin, /const ipKey = createHash/);
  assert.match(forgotPassword, /const ipKey = createHash/);
  assert.match(aiLimiter, /const key = createHash/);
});
