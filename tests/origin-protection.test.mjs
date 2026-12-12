import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const middleware = read("../src/middleware.ts");
const rootLayout = read("../src/app/layout.tsx");
const worker = read("../cloudflare/kejetia-origin-proxy.js");
const docs = read("../docs/CLOUDFLARE_ORIGIN_PROTECTION.md");
const envExample = read("../.env.example");

const cronRoutes = [
  ["/api/cron/expire-unpaid-orders", "../src/app/api/cron/expire-unpaid-orders/route.ts"],
  ["/api/cron/retry-order-emails", "../src/app/api/cron/retry-order-emails/route.ts"],
  ["/api/cron/auto-confirm-delivery", "../src/app/api/cron/auto-confirm-delivery/route.ts"],
  ["/api/cron/purge-scheduled-account-deletions", "../src/app/api/cron/purge-scheduled-account-deletions/route.ts"],
];

test("production middleware fails closed when origin verification is not configured", () => {
  assert.match(middleware, /process\.env\.NODE_ENV !== "production"/);
  assert.match(middleware, /process\.env\.ORIGIN_VERIFY_SECRET/);
  assert.match(middleware, /MIN_SECRET_LENGTH = 32/);
  assert.match(middleware, /status: 503/);
  assert.match(middleware, /status: 403/);
  assert.match(middleware, /x-kejetia-origin-verify/);
  assert.match(middleware, /crypto\.subtle\.digest/);
});

test("health checks and public framework assets remain available", () => {
  assert.match(middleware, /pathname === "\/api\/health"/);
  assert.match(middleware, /pathname\.startsWith\("\/_next\/static\/"\)/);
  assert.match(middleware, /pathname\.startsWith\("\/_next\/image\/"\)/);
  assert.match(middleware, /pathname === "\/favicon\.ico"/);
});

test("only explicit POST cron, migration, and payment webhook routes bypass origin verification", () => {
  assert.match(middleware, /CRON_ORIGIN_BYPASS_PATHS = new Set\(\[/);
  assert.match(middleware, /PAYMENT_WEBHOOK_ORIGIN_BYPASS_PATHS = new Set\(\[/);
  assert.match(middleware, /request\.method\.toUpperCase\(\) === "POST"/);
  assert.match(middleware, /PAYMENT_WEBHOOK_ORIGIN_BYPASS_PATHS\.has\(pathname\)/);
  assert.doesNotMatch(middleware, /pathname\.startsWith\("\/api\/cron/);
  for (const [route, file] of cronRoutes) {
    assert.ok(middleware.includes(`"${route}"`), `origin bypass must explicitly list ${route}`);
    const handler = read(file);
    assert.match(handler, /process\.env\.CRON_SECRET/);
    assert.match(handler, /function authorized\(request: Request\)/);
    assert.match(handler, /timingSafeEqual/);
    assert.match(handler, /if \(!authorized\(request\)\)/);
  }
  for (const [route, file, verifier] of [
    ["/api/payments/paystack/webhook", "../src/app/api/payments/paystack/webhook/route.ts", "verifyPaystackSignature"],
    ["/api/payments/flutterwave/webhook", "../src/app/api/payments/flutterwave/webhook/route.ts", "verifyFlutterwaveSignature"],
  ]) {
    assert.ok(middleware.includes(`"${route}"`), `origin bypass must explicitly list ${route}`);
    assert.match(read(file), new RegExp(verifier));
  }
  const migrationPath = "/api/internal/migrations/seller-store-name";
  const migrationHandler = read("../src/app/api/internal/migrations/seller-store-name/route.ts");
  assert.ok(middleware.includes(`"${migrationPath}"`), "migration bypass must list only the exact endpoint");
  assert.match(migrationHandler, /CRON_SECRET/);
  assert.match(migrationHandler, /isSellerStoreNameMigrationAuthorized/);
  assert.match(migrationHandler, /SELLER_STORE_NAME_MIGRATION_TRIGGER_ENABLED !== "true"/);
});

test("Cloudflare Worker overwrites caller-provided verification headers and restricts origin hosts", () => {
  assert.match(worker, /headers\.set\("x-kejetia-origin-verify", env\.ORIGIN_VERIFY_SECRET\)/);
  assert.match(worker, /origin\.protocol !== "https:"/);
  assert.match(worker, /origin\.hostname\.endsWith\("\.onrender\.com"\)/);
  assert.match(worker, /headers\.set\("x-forwarded-host", incomingUrl\.host\)/);
  assert.doesNotMatch(worker, /headers\.append\("x-kejetia-origin-verify"/);
});

test("deployment guide documents origin protection and authenticated direct cron calls", () => {
  assert.match(docs, /Do not enable the Render secret until the Worker is deployed/);
  assert.match(docs, /HTTP 403/);
  assert.match(docs, /npm test/);
  assert.match(docs, /kejetiaonlinemall\.com\/\*/);
  assert.match(docs, /CRON_SECRET/);
  assert.match(docs, /kejetia-market\.onrender\.com\/api\/cron/);
  assert.match(envExample, /ORIGIN_VERIFY_SECRET=/);
});

test("nonce-based CSP is forwarded to Next.js and enforced by the browser", () => {
  assert.match(rootLayout, /export const dynamic = "force-dynamic"/);
  assert.match(rootLayout, /Middleware assigns a fresh CSP nonce to every HTML response/);
  const homepage = read("../src/app/page.tsx");
  assert.doesNotMatch(homepage, /^"use client"/);
  assert.match(homepage, /export const dynamic = "force-dynamic"/);
  assert.match(homepage, /await connection\(\)/);
  assert.match(middleware, /const contentSecurityPolicy = \[/);
  assert.match(middleware, /requestHeaders\.set\("x-nonce", nonce\)/);
  assert.match(middleware, /requestHeaders\.set\("Content-Security-Policy", contentSecurityPolicy\)/);
  assert.match(middleware, /NextResponse\.next\(\{ request: \{ headers: requestHeaders \} \}\)/);
  assert.match(middleware, /response\.headers\.set\("Content-Security-Policy", contentSecurityPolicy\)/);
  assert.match(middleware, /script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic'/);
});


test("www production page navigations redirect to the canonical non-www origin", () => {
  assert.ok(middleware.includes('publicRequestHost === "www.kejetiaonlinemall.com"'));
  assert.match(middleware, /x-forwarded-host"[\s\S]*?\.split\(", "\)/);
  assert.match(middleware, /\.trim\(\)[\s\S]*?\.toLowerCase\(\)/);
  assert.match(middleware, /const requestHost = request\.headers\.get\("host"\)/);
  assert.match(middleware, /\.replace\(\/:\\d\+\$\//);
  assert.ok(middleware.includes('["GET", "HEAD"].includes(request.method.toUpperCase())'));
  assert.ok(middleware.includes('!pathname.startsWith("/api/")'));
  assert.ok(middleware.includes('!pathname.startsWith("/_next/")'));
  assert.ok(middleware.includes('"https://kejetiaonlinemall.com"'));
  assert.ok(middleware.includes("NextResponse.redirect(canonicalUrl, 308)"));
});

test("public browser origins are validated against trusted Cloudflare forwarding headers", () => {
  assert.match(middleware, /const PUBLIC_ORIGIN_HOSTS = new Set\(\[/);
  assert.match(middleware, /"kejetiaonlinemall\.com"/);
  assert.match(middleware, /"www\.kejetiaonlinemall\.com"/);
  assert.match(middleware, /request\.headers\.get\("x-forwarded-host"\)/);
  assert.match(middleware, /request\.headers\.get\("x-forwarded-proto"\)/);
  assert.match(middleware, /PUBLIC_ORIGIN_HOSTS\.has\(forwardedHost\)/);
  assert.match(middleware, /forwardedProto !== "https"/);
  assert.match(middleware, /new URL\(origin\)\.origin === expectedOrigin/);
  assert.match(middleware, /origin === "null"/);
  assert.match(middleware, /!providedSecret \|\| !\(await matchesSecret\(providedSecret, expectedSecret\)\)/);
});

test("origin validation does not broadly allow arbitrary forwarded hosts or protocols", () => {
  assert.match(middleware, /if \(\s*!forwardedHost \|\|\s*!PUBLIC_ORIGIN_HOSTS\.has\(forwardedHost\) \|\|\s*forwardedProto !== "https"\s*\)/);
  assert.doesNotMatch(middleware, /expectedOrigin = `\$\{forwardedProto\}:\/\/\$\{forwardedHost\}`/);
});


test("scheduled analytics reports are explicitly allowed through direct-origin middleware", () => {
  const route = read("../src/app/api/cron/analytics-reports/route.ts");
  const workflow = read("../.github/workflows/analytics-reports.yml");
  assert.ok(middleware.includes('"/api/cron/analytics-reports"'));
  assert.ok(route.includes("function authorized(request: Request)"));
  assert.ok(route.includes("timingSafeEqual"));
  assert.ok(route.includes("if (!authorized(request))"));
  assert.ok(workflow.includes("PRODUCTION_SITE_URL"));
  assert.ok(workflow.includes("/api/cron/analytics-reports"));
  assert.ok(workflow.includes("Authorization: Bearer ${CRON_SECRET}"));
});
