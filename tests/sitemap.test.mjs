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
  assert.match(sitemap, /const siteUrl = getPublicSiteUrl\(\)/);
  assert.match(sitemap, /new URL\(path, siteUrl\)\.toString\(\)/);

  for (const path of [
    "/", "/advertise", "/advertiser-legal", "/cookies", "/help", "/legal",
    "/legal/returns", "/legal/seller-guide", "/legal/support-policy",
    "/policies", "/privacy", "/seller-guide", "/seller-policies", "/terms"
  ]) {
    assert.ok(sitemap.includes(`path: "${path}"`), "Missing sitemap page: " + path);
  }

  assert.doesNotMatch(sitemap, /path:\s*"\\/returns"/, "Redirect-only /returns must not be in sitemap");
  assert.doesNotMatch(
    sitemap,
    /path:\s*"\/(?:account|cart|checkout|orders|workspace|super-admin|admin|seller\/onboarding|seller\/payouts)(?:\/|")/,
    "Private account, checkout, order, admin, and vendor-workspace routes must not be indexed"
  );
});

test("robots metadata points crawlers to the same sitemap and canonical origin", () => {
  assert.match(siteUrl, /NEXT_PUBLIC_APP_URL/);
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
