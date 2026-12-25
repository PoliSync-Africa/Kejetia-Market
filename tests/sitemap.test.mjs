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

test("robots explicitly allow public vendor discovery and exact noindex utility pages to search crawlers", () => {
  assert.ok(robots.includes('const publicVendorPaths = ["/", "/jobs", "/seller/onboarding", "/seller-guide", "/seller-policies"]'));
  assert.ok(robots.includes('const noindexLandingPaths = ["/workspace$", "/seller$", "/settings$"]'));
  assert.ok(robots.includes('"/seller/"'), "Nested vendor workspace routes must remain disallowed");

  for (const userAgent of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot", "bingbot"]) {
    assert.ok(
      robots.includes(`userAgent: "${userAgent}",
        allow: [...publicVendorPaths, ...noindexLandingPaths],
        disallow: privatePaths,`),
      `${userAgent} must allow exact noindex pages and disallow nested private paths`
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


test("only live, paid, published job vacancies are exposed for search indexing", () => {
  assert.match(sitemap, /async function getPublicJobListings/);
  assert.match(sitemap, /collection\("job_vacancies"\)/);
  assert.match(sitemap, /status:\s*"published"/);
  assert.match(sitemap, /paymentStatus:\s*"verified"/);
  assert.match(sitemap, /expiresAt:\s*\{\s*\$gt:\s*now\s*\}/);
  assert.match(sitemap, /jobEntries/);
  assert.match(sitemap, /\/jobs\//);
});

test("individual job detail pages expose safe public metadata and JobPosting structured data", () => {
  const jobPage = read("../src/app/jobs/[id]/page.tsx");
  assert.match(jobPage, /export async function generateMetadata/);
  assert.match(jobPage, /application\/ld\+json/);
  assert.match(jobPage, /JobPosting/);
  assert.match(jobPage, /paymentStatus:\s*"verified"/);
  assert.match(jobPage, /status:\s*"published"/);
  assert.match(jobPage, /expiresAt:\s*\{\s*\$gt:\s*now\s*\}/);
  assert.match(jobPage, /index:\s*true/);
  assert.doesNotMatch(jobPage, /ownerId|paymentReference|applicantIds|privateNotes|customerEmail|authorizationCode/);
});

test("public job cards link to their canonical indexable detail pages", () => {
  const jobsPage = read("../src/app/jobs/page.tsx");
  assert.ok(jobsPage.includes("encodeURIComponent(job.id)"));
  assert.ok(jobsPage.includes('className="jobs-vacancy-title-link"'));
});
