import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const siteUrl = read("../src/lib/site-url.ts");
const rootLayout = read("../src/app/layout.tsx");
const profileLayout = read("../src/app/profile/[id]/layout.tsx");
const sitemap = read("../src/app/sitemap.ts");
const robots = read("../src/app/robots.ts");
const middleware = read("../src/middleware.ts");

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
  assert.doesNotMatch(rootLayout, /alternates: \{ canonical: siteUrl \}/, "Homepage canonical must not be inherited by every route");
  const homepage = read("../src/app/page.tsx");
  assert.match(homepage, /alternates: \{ canonical: getPublicSiteUrl\(\) \}/);
  assert.match(homepage, /url: new URL\("\/", getPublicSiteUrl\(\)\)\.toString\(\)/, "homepage Open Graph URL must match the slash-terminated canonical URL");

  assert.match(profileLayout, /import \{ getPublicSiteUrl \} from "@\/lib\/site-url"/);
  assert.match(profileLayout, /const siteUrl = getPublicSiteUrl\(\)/);
  assert.doesNotMatch(profileLayout, /const siteUrl = \(process\.env\.NEXT_PUBLIC_APP_URL/);
});

test("sitemap and robots continue to use the shared canonical-origin helper", () => {
  assert.match(sitemap, /getPublicSiteUrl\(\)/);
  assert.match(robots, /getPublicSiteUrl\(\)/);
});


test("homepage SEO title, description, canonical and social preview are branded and complete", () => {
  const homepage = read("../src/app/page.tsx");
  assert.ok(homepage.includes('const homeTitle = "Buy, Sell & Find Jobs in Ghana | Kejetia Online Mall"'));
  assert.ok(homepage.includes('const homeDescription = "Shop products from Ghanaian vendors, discover local businesses and find jobs in Ghana with Kejetia Online Mall. Contact vendors directly to arrange purchases."'));
  assert.match(homepage, /alternates: \{ canonical: getPublicSiteUrl\(\) \}/);
  assert.match(homepage, /openGraph:[\s\S]*?title: homeTitle[\s\S]*?description: homeDescription[\s\S]*?images: \[\{ url: new URL\("\/og-image\.png"/);
  assert.match(homepage, /twitter:[\s\S]*?card: "summary_large_image"[\s\S]*?title: homeTitle[\s\S]*?description: homeDescription/);
});

test("product listing metadata targets shopping searches in Ghana", () => {
  const productsPage = read("../src/app/products/page.tsx");
  assert.ok(productsPage.includes('title: "Shop Products Online in Ghana | Kejetia Online Mall"'));
  assert.match(productsPage, /alternates:\s*\{\s*canonical: new URL\("\/products", getPublicSiteUrl\(\)\)\.toString\(\)\s*\}/);
  assert.match(productsPage, /openGraph:[\s\S]*?title: "Shop Products Online in Ghana \| Kejetia Online Mall"/);
  assert.match(productsPage, /twitter:[\s\S]*?title: "Shop Products Online in Ghana \| Kejetia Online Mall"/);
});

test("Jobs in Ghana page metadata targets job seekers with a dedicated title and canonical", () => {
  const jobsLayout = read("../src/app/jobs/layout.tsx");
  assert.ok(jobsLayout.includes('const title = "Jobs in Ghana | Find Jobs on Kejetia Online Mall";'));
  assert.ok(jobsLayout.includes('const description = "Find jobs in Ghana on Kejetia Online Mall. Explore vacancies by location, salary, employment type and work arrangement, or create a free job-seeker profile."'));
  assert.match(jobsLayout, /alternates:\s*\{\s*canonical: new URL\("\/jobs", siteUrl\)\s*\}/);
  assert.match(jobsLayout, /openGraph:[\s\S]*?title,[\s\S]*?description,[\s\S]*?url: new URL\("\/jobs", siteUrl\)/);
  assert.match(jobsLayout, /twitter:[\s\S]*?title,[\s\S]*?description/);
});

test("public static sitemap pages define title, description, canonical, Open Graph and Twitter metadata", () => {
  const publicPages = [
    "../src/app/page.tsx",
    "../src/app/products/page.tsx",
    "../src/app/about/page.tsx",
    "../src/app/buyer-safety/page.tsx",
    "../src/app/contact/page.tsx",
    "../src/app/faq/page.tsx",
    "../src/app/shopping-in-ghana/page.tsx",
    "../src/app/advertise/page.tsx",
    "../src/app/advertiser-legal/page.tsx",
    "../src/app/cookies/page.tsx",
    "../src/app/help/page.tsx",
    "../src/app/legal/page.tsx",
    "../src/app/legal/returns/page.tsx",
    "../src/app/legal/seller-guide/page.tsx",
    "../src/app/legal/support-policy/page.tsx",
    "../src/app/policies/page.tsx",
    "../src/app/privacy/page.tsx",
    "../src/app/seller-guide/page.tsx",
    "../src/app/seller-policies/page.tsx",
    "../src/app/terms/page.tsx",
  ];
  for (const path of publicPages) {
    const source = read(path);
    assert.match(source, /export const metadata: Metadata/, path + " must export metadata");
    assert.match(source, /title:/, path + " must define a title");
    assert.match(source, /description:/, path + " must define a description");
    assert.match(source, /alternates:\s*\{\s*canonical:/, path + " must define its own canonical");
    assert.match(source, /openGraph:/, path + " must define Open Graph metadata");
    assert.match(source, /images:\s*\[\{\s*url: new URL\("\/og-image\.png"/, path + " must use the branded OG image");
    assert.match(source, /twitter:/, path + " must define Twitter metadata");
    assert.match(source, /card: "summary_large_image"/, path + " must use a large-image social card");
  }
});

test("the branded Open Graph image is a valid 1200x630 PNG", () => {
  const png = readFileSync(new URL("../public/og-image.png", import.meta.url));
  assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", "OG asset must be a PNG");
  assert.equal(png.readUInt32BE(16), 1200, "OG image width");
  assert.equal(png.readUInt32BE(20), 630, "OG image height");
});

test("public legal/help copy does not duplicate the effective-date masthead and vendor age rule is explicit", () => {
  const help = read("../src/app/help/page.tsx");
  const sellerGuide = read("../src/app/seller-guide/page.tsx");
  const legal = read("../src/app/legal/LegalPageClient.tsx");
  const masthead = help.slice(help.indexOf('<header className="legal-header">'), help.indexOf("</header>"));
  assert.equal((masthead.match(/<p><strong>.*Effective \d{1,2} [A-Z][a-z]+ \d{4}.*<\/strong><\/p>/g) || []).length, 1);
  assert.doesNotMatch(masthead, /KEJETIA MARKET ONLINE SHOPPING MALL/);
  assert.match(sellerGuide, /at least 21 years old[\s\S]*?any of Ghana’s 16 regions[\s\S]*?GPS location capture is optional/);
  assert.match(legal, /Vendor accounts are restricted to adults aged 21 or older/);
});

test("www page navigations permanently redirect to the non-www canonical origin", () => {
  assert.match(middleware, /publicRequestHost === "www\.kejetiaonlinemall\.com"/);
  assert.match(middleware, /\["GET", "HEAD"\]\.includes\(request\.method\.toUpperCase\(\)\)/);
  assert.match(middleware, /new URL\([\s\S]*?"https:\/\/kejetiaonlinemall\.com",\s*\)/);
  assert.match(middleware, /NextResponse\.redirect\(canonicalUrl, 308\)/);
});
