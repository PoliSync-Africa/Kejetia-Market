import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const siteUrl = read("../src/lib/site-url.ts");
const rootLayout = read("../src/app/layout.tsx");
const profileLayout = read("../src/app/profile/[id]/layout.tsx");
const sitemap = read("../src/app/sitemap.ts");
const robots = read("../src/app/robots.ts");

test("production public origin cannot be overridden by an internal Render URL", () => {
  assert.match(siteUrl, /NODE_ENV === "production" && !isExplicitPreview/);
  assert.match(siteUrl, /return CANONICAL_PRODUCTION_ORIGIN/);
  assert.match(siteUrl, /https:\/\/kejetiaonlinemall\.com/);
  assert.match(siteUrl, /NEXT_PUBLIC_APP_URL/);
});

test("local development and explicitly marked previews can use a configured origin", () => {
  assert.match(siteUrl, /process\.env\.VERCEL_ENV === "preview"/);
  assert.match(siteUrl, /process\.env\.NEXT_PUBLIC_DEPLOYMENT_ENV === "preview"/);
  assert.match(siteUrl, /return parsed\.origin/);
  assert.match(siteUrl, /parsed\.protocol !== "https:" && parsed\.protocol !== "http:"/);
});

test("global and public-profile metadata share the canonical-origin helper", () => {
  assert.match(rootLayout, /import \{ getPublicSiteUrl \} from "@\/lib\/site-url"/);
  assert.match(rootLayout, /const siteUrl = getPublicSiteUrl\(\)/);
  assert.doesNotMatch(rootLayout, /const siteUrl = process\.env\.NEXT_PUBLIC_APP_URL/);
  assert.doesNotMatch(rootLayout, /alternates: \\{ canonical: siteUrl \\}/, "Homepage canonical must not be inherited by every route");
  const homepage = read("../src/app/page.tsx");
  assert.match(homepage, /alternates: \\{ canonical: getPublicSiteUrl\\(\\) \\}/);

  assert.match(profileLayout, /import \{ getPublicSiteUrl \} from "@\/lib\/site-url"/);
  assert.match(profileLayout, /const siteUrl = getPublicSiteUrl\(\)/);
  assert.doesNotMatch(profileLayout, /const siteUrl = \(process\.env\.NEXT_PUBLIC_APP_URL/);
});

test("sitemap and robots continue to use the shared canonical-origin helper", () => {
  assert.match(sitemap, /getPublicSiteUrl\(\)/);
  assert.match(robots, /getPublicSiteUrl\(\)/);
});
