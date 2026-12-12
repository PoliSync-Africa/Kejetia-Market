import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sitemap = read("../src/app/sitemap.ts");
const productPage = read("../src/app/product/[slug]/page.tsx");
const layout = read("../src/app/layout.tsx");
const productsLandingPage = read("../src/app/products/page.tsx");
const productLookup = read("../src/lib/public-product-page.ts");
const siteUrl = read("../src/lib/site-url.ts");
const robots = read("../src/app/robots.ts");
const middleware = read("../src/middleware.ts");
const layout = read("../src/app/layout.tsx");
const homepageSeo = read("../src/lib/homepage-seo-products.ts");
const locationPage = read("../src/app/location/[region]/page.tsx");

test("sitemap includes only canonical product slugs from active products and approved sellers", () => {
  assert.match(sitemap, /status: "active"/);
  assert.ok(sitemap.includes('status: "approved"'));
  assert.ok(sitemap.includes('businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] }'));
  assert.ok(sitemap.includes("vendorSubscription: 1"));
  assert.ok(sitemap.includes("periodEnd > now"));
  assert.ok(sitemap.includes('["trial", "active"].includes(String(subscription?.status || ""))'));
  assert.match(sitemap, /role: "seller", sellerStatus: "approved"/);
  assert.match(sitemap, /PUBLIC_SLUG_PATTERN/);
  assert.match(sitemap, /new URL\(\`\/product\/\$\{encodeURIComponent\(slug\)\}\`, siteUrl\)/);
  assert.match(sitemap, /approvedSellerIds = approvedSellers\.flatMap\(\(seller\) => \[String\(seller\._id\), seller\._id\]\)/);
  assert.match(sitemap, /sellerId: \{ \$in: approvedSellerIds \}/);
  assert.match(sitemap, /slug: \{ \$type: "string", \$ne: "" \}/);
  assert.match(sitemap, /catch(?: \(error\))? \{/);
});

test("product detail route validates slug and enforces public seller eligibility", () => {
  assert.ok(productLookup.includes("/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)"));
  assert.match(productLookup, /slug, status: "active"/);
  assert.match(productLookup, /role: "seller", sellerStatus: "approved"/);
  assert.match(productLookup, /businessType: \{ \$in: \["retail", "wholesale", "suppliers", "manufacturers"\] \}/);
  assert.match(productPage, /notFound\(\)/);
  assert.match(productPage, /alternates: \{ canonical \}/);
  assert.match(productPage, /toPublicProduct\(product\)/);
});

test("static sitemap pages, canonical domain, and robots discovery remain intact", () => {
  for (const path of ["/", "/advertise", "/help", "/privacy", "/terms", "/products"]) {
    assert.ok(sitemap.includes(`path: "${path}"`), "Missing sitemap page: " + path);
  }
  assert.match(siteUrl, /https:\/\/kejetiaonlinemall\.com/);
  assert.match(robots, /sitemap:\s*`\$\{siteUrl\}\/sitemap\.xml`/);
  assert.match(middleware, /"\/sitemap\.xml"/);
});

test("homepage declares search metadata and a branded social preview image", () => {
  assert.match(homepage, /title: homeTitle/);
  assert.match(homepage, /description: homeDescription/);
  assert.match(homepage, /alternates: \{ canonical: getPublicSiteUrl\(\) \}/);
  assert.match(homepage, /openGraph: \{/);
  assert.match(homepage, /twitter: \{/);
  assert.match(homepage, /\/og-image\.png/);
  assert.match(layout, /const shareImage = "\/og-image\.png"/);
});

test("product listing landing page declares its own canonical URL", () => {
  assert.match(productsLandingPage, /alternates: \{ canonical: new URL\("\/products", getPublicSiteUrl\(\)\)\.toString\(\) \}/);
});

test("product metadata uses the site title template and includes safe Product structured data", () => {
  assert.match(productPage, /return \{\s*title,\s*description,/);
  assert.doesNotMatch(productPage, /\$\{title\} \| Kejetia Market/);
  assert.match(productPage, /alternates: \{ canonical \}/);
  assert.match(productPage, /application\/ld\+json/);
  assert.match(productPage, /"@type": "Product"/);
  assert.match(productPage, /priceCurrency: "GHS"/);
  assert.match(productPage, /JSON\.stringify\(structuredData\)\.replace/);
  assert.match(productPage, /twitter: \{/);
});

test("homepage emits crawlable links only for active products with approved subscribed vendors", () => {
  const homepage = read("../src/app/page.tsx");
  const homepageClient = read("../src/app/HomePageClient.tsx");
  assert.match(homepage, /getHomepageProductLinks/);
  assert.match(homepageSeo, /status: "approved", businessType: \{ \$in: allowedBusinessTypes \}/);
  assert.match(homepageSeo, /\["trial", "active"\]\.includes\(String\(subscription\?\.status \|\| ""\)\)/);
  assert.match(homepageSeo, /role: "seller", sellerStatus: "approved"/);
  assert.match(homepageSeo, /status: "active"/);
  assert.match(homepageSeo, /sellerId: \{ \$in: approvedSellerIds \}/);
  assert.match(homepageSeo, /limit\(12\)/);
  assert.doesNotMatch(homepage, /MONGODB_URI|process\.env/);
  assert.match(homepageClient, /seo-listing-links/);
  assert.match(homepageClient, /href=\{\`\/product\/\$\{encodeURIComponent\(item\.slug\)\}\`\}/);
});

test("root metadata declares the configured canonical production origin", () => {
  assert.match(layout, /metadataBase: new URL\(siteUrl\)/);
  assert.doesNotMatch(layout, /alternates: \{ canonical: siteUrl \}/);
  const homepage = read("../src/app/page.tsx");
  assert.match(homepage, /alternates: \{ canonical: getPublicSiteUrl\(\) \}/);
  assert.match(layout, /url: siteUrl/);
});

test("account utility pages are marked noindex and nofollow", () => {
  for (const path of ["../src/app/account/layout.tsx", "../src/app/settings/layout.tsx", "../src/app/cart/layout.tsx"]) {
    const utilityLayout = read(path);
    assert.match(utilityLayout, /robots: \{ index: false, follow: false \}/, "Missing noindex metadata in " + path);
  }
});

test("location landing pages only surface eligible listings from GPS-verified Ghana regions", () => {
  assert.match(locationPage, /"ashanti-region": "Ashanti Region"/);
  assert.match(locationPage, /"greater-accra-region": "Greater Accra Region"/);
  assert.match(locationPage, /"shopGps\.verifiedRegion": regionName/);
  assert.match(locationPage, /status: "approved"/);
  assert.match(locationPage, /periodEnd > now/);
  assert.match(locationPage, /role: "seller", sellerStatus: "approved"/);
  assert.match(locationPage, /status: "active"/);
  assert.match(locationPage, /robots: \{ index: false, follow: true \}/);
  assert.match(locationPage, /"@type": "ItemList"/);
  assert.match(sitemap, /getLiveLocationSlugs/);
  assert.match(sitemap, /"shopGps\.verifiedRegion": \{ \$in: \["Ashanti Region", "Greater Accra Region"\] \}/);
  assert.match(sitemap, /activeProductSellerIds/);
});
