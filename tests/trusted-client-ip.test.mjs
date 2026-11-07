import test from "node:test";
import assert from "node:assert/strict";
import { isIP } from "node:net";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const resolver = read("../src/lib/trusted-client-ip.ts");
const signin = read("../src/app/api/auth/signin/route.ts");
const forgotPassword = read("../src/app/api/auth/forgot-password/route.ts");
const aiLimiter = read("../src/lib/ai-rate-limit.ts");
const advertiserSignup = read("../src/app/api/advertiser/signup/route.ts");
const resetPassword = read("../src/app/api/auth/reset-password/route.ts");

const executableResolverSource = resolver
  .replace('import { isIP } from "node:net";', "")
  .replace("export function getTrustedClientIp(request: Request): string | null {", "function getTrustedClientIp(request) {");
const resolverSandbox = { isIP };
runInNewContext(executableResolverSource + "\nglobalThis.getTrustedClientIp = getTrustedClientIp;", resolverSandbox);
const getTrustedClientIp = resolverSandbox.getTrustedClientIp;
const requestWithHeaders = (headers) => ({
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
});

test("trusted client IP resolver accepts valid IPv4 and IPv6 at runtime", () => {
  assert.equal(getTrustedClientIp(requestWithHeaders({ "cf-connecting-ip": "203.0.113.7" })), "203.0.113.7");
  assert.equal(getTrustedClientIp(requestWithHeaders({ "cf-connecting-ip": "2001:db8::1" })), "2001:db8::1");
});

test("trusted client IP resolver rejects missing or malformed headers at runtime", () => {
  assert.equal(getTrustedClientIp(requestWithHeaders({})), null);
  assert.equal(getTrustedClientIp(requestWithHeaders({ "cf-connecting-ip": "not-an-ip" })), null);
  assert.equal(getTrustedClientIp(requestWithHeaders({ "cf-connecting-ip": "203.0.113.7, 198.51.100.2" })), null);
  assert.equal(getTrustedClientIp(requestWithHeaders({ "x-forwarded-for": "203.0.113.7", "x-real-ip": "203.0.113.7" })), null);
});
test("trusted client IP resolver uses Cloudflare's visitor-IP header and validates it", () => {
  assert.match(resolver, /headers\.get\("cf-connecting-ip"\)/);
  assert.match(resolver, /isIP\(candidate\) !== 0/);
  assert.match(resolver, /:\s*null/);
  assert.doesNotMatch(resolver, /headers\.get\("x-forwarded-for"\)/);
  assert.doesNotMatch(resolver, /headers\.get\("x-real-ip"\)/);
  assert.doesNotMatch(resolver, /TRUSTED_PROXY_HOPS/);
});

test("sign-in, password recovery, and AI rate limits share the trusted IP resolver", () => {
  for (const [name, source] of [
    ["password recovery", forgotPassword],
    ["AI rate limiting", aiLimiter],
    ["advertiser signup", advertiserSignup],
    ["password reset verification", resetPassword],
  ]) {
    assert.match(source, /getTrustedClientIp\(request\)/, name);
    if (name === "password recovery") {
      assert.match(source, /process\.env\.NODE_ENV === "production" && !trustedIp/);
      assert.match(source, /const clientIp = trustedIp \|\| "development"/);
    } else {
      assert.match(source, /\|\| "unknown"/, name + " must use a defined fallback when IP cannot be resolved");
    }
    assert.doesNotMatch(source, /headers\.get\("x-forwarded-for"\)/, name + " must not parse caller-controlled X-Forwarded-For");
    assert.doesNotMatch(source, /headers\.get\("x-forwarded-for"\)/, name + " must not parse caller-controlled X-Forwarded-For");
    assert.doesNotMatch(source, /headers\.get\("x-real-ip"\)/, name + " must not trust X-Real-IP directly");
  }
  assert.match(signin, /const clientIp = getTrustedClientIp\(request\);/);
  assert.match(signin, /process\.env\.NODE_ENV === "production" && !clientIp/);
  assert.match(signin, /consumeSigninAttempt\(db, identifierKey, 10, now\)/);
  assert.match(signin, /30, now/);
  assert.doesNotMatch(signin, /getTrustedClientIp\(request\) \|\| "unknown"/);
  assert.match(signin, /status:\s*503/);
  assert.match(signin, /"Cache-Control":\s*"no-store"/);
  assert.match(signin, /"Retry-After":\s*"60"/);
  assert.ok(
    signin.indexOf('process.env.NODE_ENV === "production" && !clientIp') <
      signin.indexOf("consumeSigninAttempt(db, identifierKey, 10, now)"),
    "production must reject missing trusted IP before consuming rate-limit buckets"
  );
});

test("missing or malformed trusted IP cannot disable IP rate limiting", () => {
  assert.match(signin, /const clientIp = getTrustedClientIp/);
  assert.match(forgotPassword, /const ipKey = createHash/);
  assert.match(aiLimiter, /const key = createHash/);
  assert.match(advertiserSignup, /const ipKey = createHash/);
  assert.match(resetPassword, /const ipKey = createHash/);
  assert.match(advertiserSignup, /const clientIp = getTrustedClientIp\(request\) \|\| "unknown"/);
  assert.match(resetPassword, /const clientIp = getTrustedClientIp\(request\) \|\| "unknown"/);
  assert.doesNotMatch(advertiserSignup, /ipKey \? await consumeSignupAttempt/);
});
