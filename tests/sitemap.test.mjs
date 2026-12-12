import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sitemap = read("../src/app/sitemap.ts");
const robots = read("../src/app/robots.ts");
const siteUrl = read("../src/lib/site-url.ts");
const middleware = read("../src/middleware.ts");

test("sitemap metadata route lists canonical public information pages", () => {
  assert.ok(sitemap.includes("export default async function sitemap(): Promise<MetadataRoute.Sitemap>"));
  assert.match(siteUrl, /NEXT_PUBLIC_APP_URL/);
  assert.match(sitemap, /const siteUrl = getPublicSiteUrl\(\)/);
  assert.match(sitemap, /new URL\(path, siteUrl\)\.toString\(\)/);

  for (const path of [
    "/", "/about", "/buyer-safety", "/contact", "/faq", "/shopping-in-ghana",
    "/advertise", "/advertiser-legal", "/cookies", "/help", "/legal",
    "/legal/returns", "/legal/seller-guide", "/legal/support-policy",
    "/policies", "/privacy", "/seller-guide", "/seller-policies", "/terms"
  ]) {
    assert.ok(sitemap.includes(`path: "${path}"`), "Missing sitemap page: " + path);
  }

  assert.ok(!sitemap.includes('path: "/returns"'), "Redirect-only /returns must not be in sitemap");
  assert.doesNotMatch(
    sitemap,
    /path:\s*"\/(?:account|cart|checkout|orders|workspace|super-admin|admin|seller(?:\/|")|seller\/onboarding|seller\/payouts)(?:\/|")/,
    "Private account, checkout, order, admin, legacy seller, and vendor-workspace routes must not be indexed"
  );
});

test("robots explicitly allow public vendor discovery to search crawlers", () => {
  assert.match(robots, /const publicVendorPaths = \["\/", "\/seller\/onboarding", "\/seller-guide", "\/seller-policies"\]/);
  assert.match(robots, /const noindexLandingPaths = \\["\\/workspace\\$", "\\/seller\\$", "\\/settings\\$", "\\/cart\\$"\\]/);\n  assert.match(robots, /"\\/seller\\/"/, "Nested vendor workspace routes must remain disallowed");

  for (const userAgent of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot", "bingbot"]) {
    const escapedAgent = userAgent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(
      robots,
      new RegExp(`userAgent: "${escapedAgent}",\\s*allow: \\[...publicVendorPaths, ...noindexLandingPaths\\],\\s*disallow: privatePaths`),
      `${userAgent} must explicitly allow public vendor onboarding and disallow private paths`
    );
  }

  assert.match(robots, /userAgent: "GPTBot",\s*disallow: "\/"/);
  assert.match(robots, /userAgent: "ClaudeBot",\s*disallow: "\/"/);
});

test("robots metadata points crawlers to the same sitemap and canonical origin", () => {
  assert.match(siteUrl, /https:\/\/kejetiaonlinemall\.com/);
  assert.match(robots, /getPublicSiteUrl\(\)/);
  assert.match(robots, /sitemap:\s*`\$\{siteUrl\}\/sitemap\.xml`/);
  assert.match(robots, /host: siteUrl/);
});

test("sitemap remains an exact public read-only discovery endpoint", () => {
  assert.match(middleware, /"\/sitemap\.xml"/);
  assert.match(middleware, /\["GET", "HEAD"\]\.includes\(request\.method\.toUpperCase\(\)\)/);
  assert.match(middleware, /PUBLIC_DISCOVERY_PATHS\.has\(pathname\)/);
});
