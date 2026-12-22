import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sitemap = read("../src/app/sitemap.ts");
const robots = read("../src/app/robots.ts");
const siteUrl = read("../src/lib/site-url.ts");
const middleware = read("../src/middleware.ts");
const returnsRoute = read("../src/app/returns/page.tsx");
const helpPage = read("../src/app/help/page.tsx");
const homePageClient = read("../src/app/HomePageClient.tsx");
const sellerGuidePage = read("../src/app/seller-guide/page.tsx");

test("sitemap emits absolute canonical URLs for a deliberate public-page allowlist", () => {
  assert.ok(sitemap.includes("export default async function sitemap(): Promise<MetadataRoute.Sitemap>"));
  assert.match(sitemap, /getPublicSiteUrl\(\)/);
  assert.match(sitemap, /new URL\(path, siteUrl\)\.toString\(\)/);

  const publicPaths = [
    'path: "/"',
    'path: "/jobs"',
    'path: "/advertise"',
    'path: "/help"',
    'path: "/legal"',
    'path: "/legal/returns"',
    'path: "/privacy"',
    'path: "/seller-guide"',
    'path: "/seller-policies"',
    'path: "/terms"',
  ];
  for (const path of publicPaths) assert.ok(sitemap.includes(path), `Missing expected public sitemap entry: ${path}`);

  assert.ok(sitemap.includes('path: "/legal/returns"'), "Canonical returns policy must be listed");
  assert.ok(!sitemap.includes('path: "/returns"'), "Redirect-only returns URL must not be listed");

  for (const privatePath of [
    'path: "/account"',
    'path: "/cart"',
    'path: "/checkout"',
    'path: "/orders"',
    'path: "/workspace"',
    'path: "/admin"',
    'path: "/super-admin"',
    'path: "/seller/dashboard"',
  ]) {
    assert.ok(!sitemap.includes(privatePath), `Private path must not appear in sitemap: ${privatePath}`);
  }
});

test("robots.txt points crawlers to the same canonical sitemap origin", () => {
  assert.ok(robots.includes("sitemap: `${siteUrl}/sitemap.xml`"));
  assert.match(robots, /host: siteUrl/);
  assert.match(robots, /disallow: privatePaths/);
  assert.match(robots, /"\/api\/"|\/api\//);
  assert.match(siteUrl, /NEXT_PUBLIC_APP_URL/);
  assert.match(siteUrl, /https:\/\/kejetiaonlinemall\.com/);
});

test("sitemap is an exact public read-only discovery route, not a general origin bypass", () => {
  assert.match(sitemap, /listCollections\(\{ name: "products" \}/, "Missing catalogue collection should be observable");
  assert.match(sitemap, /Failed to query eligible product URLs/, "Catalogue query failures should be logged");
  assert.match(middleware, /PUBLIC_DISCOVERY_PATHS = new Set\(\[/);
  assert.match(middleware, /"\/sitemap\.xml"/);
  assert.match(middleware, /\["GET", "HEAD"\]\.includes\(request\.method\.toUpperCase\(\)\)/);
});


test("redirect-only returns URL is excluded and internal links use the canonical policy URL", () => {
  assert.match(returnsRoute, /redirect\("\/legal\/returns"\)/);
  assert.ok(sitemap.includes('path: "/legal/returns"'), "Canonical returns policy must be listed");
  assert.ok(!sitemap.includes('path: "/returns"'), "Redirect-only returns URL must not be listed");
  for (const [name, source] of [["help", helpPage], ["homepage footer", homePageClient], ["vendor guide", sellerGuidePage]]) {
    assert.ok(!source.includes('href="/returns"'), name + " must link directly to /legal/returns");
  }
});
