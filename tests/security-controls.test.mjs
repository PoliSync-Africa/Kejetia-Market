import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
  const middleware = read("../src/middleware.ts");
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

test("unsafe browser requests reject cross-origin and null origins", () => {
  const middleware = read("../src/middleware.ts");
  assert.match(middleware, /isUnsafeMethod\(request\.method\)/);
  assert.match(middleware, /hasValidRequestOrigin\(request\)/);
  assert.match(middleware, /origin === "null"/);
  assert.match(middleware, /new URL\(origin\)\.origin === expectedOrigin/);
  assert.match(middleware, /const PUBLIC_ORIGIN_HOSTS = new Set\(\[/);
  assert.match(middleware, /PUBLIC_ORIGIN_HOSTS\.has\(forwardedHost\)/);
  assert.match(middleware, /getDirectPreviewHostname\(process\.env\.RENDER_EXTERNAL_HOSTNAME\)/);
  assert.match(middleware, /isDirectPreviewRequest\(\{/);
  assert.match(middleware, /renderExternalHostname: process\.env\.RENDER_EXTERNAL_HOSTNAME/);
  assert.doesNotMatch(middleware, /kejetia-market-pr-\d+\.onrender\.com/);
  assert.match(middleware, /request\.method\.toUpperCase\(\) === "POST" &&/);
  assert.match(middleware, /CRON_ORIGIN_BYPASS_PATHS\.has\(pathname\) \|\| PAYMENT_WEBHOOK_ORIGIN_BYPASS_PATHS\.has\(pathname\)/);
  assert.match(middleware, /forwardedProto !== "https"/);
  assert.match(middleware, /expectedOrigin = request\.nextUrl\.origin/);
  assert.match(middleware, /Cross-origin request rejected/);
  assert.match(middleware, /\["GET", "HEAD", "OPTIONS"\]/);
});

test("client module graph never embeds private server credentials", () => {
  const forbidden = /process\.env\.(?:MONGODB_URI|PAYSTACK_SECRET_KEY|R2_SECRET_ACCESS_KEY|ORIGIN_VERIFY_SECRET|CRON_SECRET|EMAIL_VERIFICATION_CODE_PEPPER)/;
  const candidates = [
    ...sourceFiles("src/app", new Set([".tsx"])),
    ...sourceFiles("src/components", new Set([".tsx"]))
  ];
  const srcRoot = fileURLToPath(new URL("../src/", import.meta.url));
  const visited = new Set();
  const pending = candidates.filter(path => /^\s*["']use client["'];?/m.test(readFileSync(path, "utf8")));

  function resolveLocalImport(fromFile, specifier) {
    let base;
    if (specifier.startsWith("@/")) base = resolve(srcRoot, specifier.slice(2));
    else if (specifier.startsWith(".")) base = resolve(dirname(fromFile), specifier);
    else return null;

    const possibilities = [base, ...[".tsx", ".ts", ".jsx", ".js"].map(ext => base + ext),
      ...["index.tsx", "index.ts", "index.jsx", "index.js"].map(name => resolve(base, name))];
    return possibilities.find(path => existsSync(path)) ?? null;
  }

  while (pending.length) {
    const path = pending.pop();
    if (visited.has(path)) continue;
    visited.add(path);
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, forbidden, "Private environment variable referenced in client module graph: " + path);

    // Next.js treats local modules imported by a client entrypoint as part of
    // that client bundle, even when the imported file lacks its own directive.
    const importPattern = /(?:\bfrom\s*|\bimport\s*)["']([^"']+)["']/g;
    for (const match of source.matchAll(importPattern)) {
      const localPath = resolveLocalImport(path, match[1]);
      if (localPath && !visited.has(localPath)) pending.push(localPath);
    }
  }
});

test("user-provided content is not injected as raw HTML in TSX", () => {
  const files = [
    ...sourceFiles("src/app", new Set([".tsx"])),
    ...sourceFiles("src/components", new Set([".tsx"]))
  ];
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    if (!source.includes("dangerouslySetInnerHTML")) continue;

    // The only permitted raw-HTML sink is the fixed, server-authored JSON-LD
    // payload in the root layout. Escape "<" before placing serialized JSON
    // in a script element so data cannot terminate the script tag.
    assert.ok(path.endsWith("/src/app/layout.tsx"), "Unexpected raw HTML sink in " + path);
    assert.equal((source.match(/dangerouslySetInnerHTML/g) || []).length, 1, "Unexpected additional raw HTML sink in " + path);
    assert.match(source, /const siteStructuredData = \[/, "Structured data must be defined as a static server-side constant");
    assert.match(source, /__html:\s*JSON\.stringify\(siteStructuredData\)\.replace\(\/</, "JSON-LD must serialize the fixed payload and escape less-than characters");
  }
});

test("MongoDB API handlers do not accept entire request bodies as query filters", () => {
  const files = sourceFiles("src/app/api", new Set([".ts"]));
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, /\.find(?:One)?\(\s*(?:body|parsedBody\.value|request\.body)\s*[,)]/, "Untrusted object used as a database filter in " + path);
  }
});

test("password recovery codes expire, have bounded guesses, and are consumed once", () => {
  const forgot = read("../src/app/api/auth/forgot-password/route.ts");
  const reset = read("../src/app/api/auth/reset-password/route.ts");
  assert.match(forgot, /expiresAt: new Date\(now\.getTime\(\) \+ 10 \* 60_000\)/);
  assert.match(forgot, /hashEmailVerificationCode\(code\)/);
  assert.match(reset, /expiresAt: \{ \$gt: now \}/);
  assert.match(reset, /attempts: \{ \$lt: 5 \}/);
  assert.match(reset, /deleteOne\(\{ _id: record\._id, codeHash, expiresAt: \{ \$gt: now \} \}\)/);
  assert.match(reset, /deleteMany\(\{ userId: record\.userId \}\)/);
});

test("uploads enforce bounded body size, account quotas, and image normalization", () => {
  const uploads = read("../src/app/api/uploads/route.ts");
  const imageProcessing = read("../src/lib/image-processing.ts");
  assert.match(uploads, /MAX_IMAGE_UPLOAD_BYTES/);
  assert.match(uploads, /maxRequestBodyBytes/);
  assert.match(uploads, /status: 413/);
  assert.match(uploads, /status: 429/);
  assert.match(uploads, /normalizeImageBuffer/);
  assert.match(imageProcessing, /sharp/);
  assert.match(imageProcessing, /webp/);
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
  ]) assert.ok(config.includes(header), "Missing security header: " + header);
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
    assert.match(read(path), pattern, "Expected owner-scoped database access in " + path);
  }
});

test("public discovery documents are readable without bypassing protected application routes", () => {
  const middleware = read("../src/middleware.ts");
  assert.match(middleware, /const PUBLIC_DISCOVERY_PATHS = new Set\(\[/);
  for (const path of ["/robots.txt", "/llms.txt", "/.well-known/ard.json", "/manifest.webmanifest", "/sitemap.xml"]) {
    assert.ok(middleware.includes(`"${path}"`), "Missing public discovery path: " + path);
  }
  assert.match(middleware, /\["GET", "HEAD"\]\.includes\(request\.method\.toUpperCase\(\)\)/);
  assert.match(middleware, /PUBLIC_DISCOVERY_PATHS\.has\(pathname\)/);
  assert.match(middleware, /expectedSecret\.length < MIN_SECRET_LENGTH/);
});

test("ARD manifest is discoverable and contains required public entry fields", () => {
  const layout = read("../src/app/layout.tsx");
  const ard = read("../src/app/.well-known/ard.json/route.ts");
  assert.match(layout, /rel="ard" href="\/\.well-known\/ard\.json"/);
  assert.match(ard, /entries:/);
  assert.match(ard, /identifier:/);
  assert.match(ard, /displayName:/);
  assert.match(ard, /type: "text\/html"/);
  assert.match(ard, /url:/);
  assert.match(ard, /representativeQueries:/);
});


test("server-side Sentry events redact identity, request secrets, query strings, and sensitive span attributes", () => {
  const sentry = read("../src/sentry.server.config.ts");
  assert.match(sentry, /traceLifecycle: "static"/);
  assert.match(sentry, /beforeSend\(event\)/);
  assert.match(sentry, /delete event\.user/);
  for (const field of ["cookies", "headers", "data", "query_string"]) {
    assert.ok(sentry.includes("delete event.request." + field), "Sentry error events must omit request " + field);
  }
  assert.match(sentry, /event\.request\.url = event\.request\.url\.split\("\?"\)\[0\]/);
  assert.match(sentry, /beforeSendTransaction\(event\)/);
  assert.match(sentry, /delete event\.extra/);
  assert.match(sentry, /delete contexts\.request/);
  assert.match(sentry, /delete contexts\.response/);
  assert.match(sentry, /beforeSendSpan: Sentry\.withStaticSpan/);
  for (const key of ["url.query", "http.url", "http.target", "http.request.header.cookie", "http.request.header.authorization", "http.request.header.set-cookie"]) {
    assert.ok(sentry.includes(JSON.stringify(key)), "Sentry span scrubber must remove " + key);
  }
});
