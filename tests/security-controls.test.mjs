import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function sourceFiles(directory, extensions = new Set([".tsx"])) {
  const absolute = new URL(directory, root);
  const results = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const path = join(absolute.pathname, entry.name);
    if (entry.isDirectory()) results.push(...sourceFiles(path, extensions));
    else if ([...extensions].some(extension => path.endsWith(extension))) results.push(path);
  }
  return results;
}

test("passwords are salted and hashed; session tokens are stored as hashes", () => {
  const auth = read("../src/lib/auth.ts");
  assert.match(auth, /scrypt/);
  assert.match(auth, /randomBytes\(16\)/);
  assert.match(auth, /timingSafeEqual/);
  assert.match(auth, /hashSessionToken\(token\)/);
  assert.match(auth, /httpOnly:\s*true/);
  assert.match(auth, /secure:\s*process\.env\.NODE_ENV === "production"/);
  assert.match(auth, /sameSite:\s*"lax"/);
});

test("origin verification fails closed and response CSP blocks framing and unsafe script sources", () => {
  const middleware = read("../middleware.ts");
  assert.match(middleware, /expectedSecret\.length < MIN_SECRET_LENGTH/);
  assert.match(middleware, /status: 503/);
  assert.match(middleware, /status: 403/);
  assert.match(middleware, /"object-src 'none'"/);
  assert.match(middleware, /"frame-ancestors 'none'"/);
  assert.match(middleware, /"form-action 'self'"/);
  assert.match(middleware, /script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic'/);
  assert.doesNotMatch(middleware, /script-src[^\n]*https:/);
  assert.match(middleware, /"upgrade-insecure-requests"/);
});

test("browser-facing source never embeds private server credentials", () => {
  const forbidden = /process\.env\.(?:MONGODB_URI|PAYSTACK_SECRET_KEY|R2_SECRET_ACCESS_KEY|ORIGIN_VERIFY_SECRET|CRON_SECRET|EMAIL_VERIFICATION_CODE_PEPPER)/;
  const files = [
    ...sourceFiles("src/app", new Set([".tsx"])),
    ...sourceFiles("src/components", new Set([".tsx"]))
  ];
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, forbidden, `Private environment variable referenced in browser-facing source: ${path}`);
  }
});

test("user-provided content is not injected as raw HTML in TSX", () => {
  const files = [
    ...sourceFiles("src/app", new Set([".tsx"])),
    ...sourceFiles("src/components", new Set([".tsx"]))
  ];
  for (const path of files) {
    assert.doesNotMatch(readFileSync(path, "utf8"), /dangerouslySetInnerHTML/, `Review raw HTML injection in ${path}`);
  }
});

test("MongoDB API handlers do not accept entire request bodies as query filters", () => {
  const files = sourceFiles("src/app/api", new Set([".ts"]));
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, /\.find(?:One)?\(\s*(?:body|parsedBody\.value|request\.body)\s*[,)]/, `Untrusted object used as a database filter in ${path}`);
  }
});

test("baseline security headers are present", () => {
  const config = read("../next.config.ts");
  for (const header of [
    "X-Content-Type-Options",
    "Strict-Transport-Security",
    "Referrer-Policy",
    "X-Frame-Options",
    "X-Permitted-Cross-Domain-Policies",
    "Cross-Origin-Opener-Policy"
  ]) assert.ok(config.includes(header), `Missing security header: ${header}`);
});


test("private resources are scoped to the authenticated owner", () => {
  const checks = [
    ["../src/app/api/cart/route.ts", /findOne\(\{ userId: user\._id \}/],
    ["../src/app/api/orders/route.ts", /buyerId: user\._id/],
    ["../src/app/api/seller/products/route.ts", /sellerId: user\._id\.toString\(\)/],
    ["../src/app/api/notifications/route.ts", /recipientId: user\._id/],
    ["../src/app/api/seller/payout-account/route.ts", /userId: user\._id/]
  ];
  for (const [path, pattern] of checks) {
    assert.match(read(path), pattern, `Expected owner-scoped database access in ${path}`);
  }
});
