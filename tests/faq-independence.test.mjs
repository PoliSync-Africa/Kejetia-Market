import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sitemap = read("../src/app/sitemap.ts");
const productPage = read("../src/app/product/[slug]/page.tsx");
const productsLandingPage = read("../src/app/products/page.tsx");
const productsStorefront = read("../src/app/products/ProductsStorefront.tsx");
const productLookup = read("../src/lib/public-product-page.ts");
const siteUrl = read("../src/lib/site-url.ts");
const robots = read("../src/app/robots.ts");
const middleware = read("../src/middleware.ts");
const layout = read("../src/app/layout.tsx");
const homepage = read("../src/app/page.tsx");
const homepageSeo = read("../src/lib/homepage-seo-products.ts");
const locationPage = read("../src/app/location/[region]/page.tsx");
const sellerPolicy = read("../src/app/seller-policies/page.tsx");
const rolePolicy = read("../docs/BUYER_SELLER_COMPANY_ADVERTISER_ROLES.md");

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

test("all static sitemap pages provide page-specific Open Graph and Twitter metadata", () => {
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
    const page = read(path);
    assert.match(page, /title:/, "Missing page title in " + path);
    assert.match(page, /description:/, "Missing page description in " + path);
    assert.match(page, /openGraph: \{/, "Missing Open Graph metadata in " + path);
    assert.match(page, /twitter: \{/, "Missing Twitter metadata in " + path);
    assert.match(page, /og-image\.png/, "Missing branded social image in " + path);
  }
});

test("listing-backed location pages provide canonical branded social metadata", () => {
  assert.match(locationPage, /alternates: \{ canonical \}/);
  assert.match(locationPage, /openGraph: \{/);
  assert.match(locationPage, /twitter: \{/);
  assert.match(locationPage, /og-image\.png/);
  assert.match(locationPage, /listings\.length \? \{\} : \{ robots: \{ index: false, follow: true \} \}/);
});

test("vendor age requirements stay aligned across public policy and role documentation", () => {
  assert.match(sellerPolicy, /Vendors must be at least 21 years old/);
  assert.match(rolePolicy, /Seller applicants must be at least 21 years old/);
  assert.doesNotMatch(rolePolicy, /Seller applicants must be at least 18 years old/);
});

test("product listing landing page declares its own canonical URL", () => {
  assert.match(productsLandingPage, /alternates: \{ canonical: new URL\("\/products", getPublicSiteUrl\(\)\)\.toString\(\) \}/);
});

test("products landing page server-renders crawlable links to genuine eligible listings", () => {
  assert.match(productsLandingPage, /getHomepageProductLinksResult/);
  assert.match(productsLandingPage, /await getHomepageProductLinksResult\(\)/);
  assert.match(productsLandingPage, /seoProductLinks=\{productResult\.links\}/);
  assert.match(productsLandingPage, /initialCatalogueStatus=\{productResult\.status\}/);
  assert.match(productsStorefront, /initialCatalogueStatus === "unavailable"/);
  assert.match(productsStorefront, /initialCatalogueStatus === "available"/);
  assert.match(productsStorefront, /Browse current product listings/);
  assert.match(productsStorefront, /seoProductLinks\.map/);
  assert.match(productsStorefront, /encodeURIComponent\(item\.slug\)/);
  assert.match(productsStorefront, /useState\(initialCatalogueStatus === "available"\)/);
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
  for (const path of ["../src/app/account/layout.tsx", "../src/app/settings/layout.tsx"]) {
    const utilityLayout = read(path);
    assert.match(utilityLayout, /robots: \{ index: false, follow: false \}/, "Missing noindex metadata in " + path);
  }
});

test("regional landing pages cover all 16 regions and do not require GPS verification", () => {
  const regions = [["ahafo-region","Ahafo","Ahafo Region"],["ashanti-region","Ashanti","Ashanti Region"],["bono-region","Bono","Bono Region"],["bono-east-region","Bono East","Bono East Region"],["central-region","Central","Central Region"],["eastern-region","Eastern","Eastern Region"],["greater-accra-region","Greater Accra","Greater Accra Region"],["north-east-region","North East","North East Region"],["northern-region","Northern","Northern Region"],["oti-region","Oti","Oti Region"],["savannah-region","Savannah","Savannah Region"],["upper-east-region","Upper East","Upper East Region"],["upper-west-region","Upper West","Upper West Region"],["volta-region","Volta","Volta Region"],["western-region","Western","Western Region"],["western-north-region","Western North","Western North Region"]];
  for (const [slug, value, name] of regions) {
    assert.ok(locationPage.includes(`"${slug}": { value: "${value}", name: "${name}" }`), `Missing regional landing page for ${name}`);
    assert.ok(sitemap.includes(`{ slug: "${slug}", value: "${value}", name: "${name}" }`), `Sitemap must support ${name}`);
  }
  assert.match(locationPage, /region: \{ \$in: \[regionValue, regionName\] \}/);
  assert.match(locationPage, /"shopGps\.verifiedRegion": \{ \$in: \[regionValue, regionName\] \}/);
  assert.doesNotMatch(locationPage, /GPS-verified vendors/);
  assert.match(locationPage, /status: "approved"/);
  assert.match(locationPage, /periodEnd > now/);
  assert.match(locationPage, /role: "seller", sellerStatus: "approved"/);
  assert.match(locationPage, /status: "active"/);
  assert.match(locationPage, /robots: \{ index: false, follow: true \}/);
  assert.match(locationPage, /"@type": "ItemList"/);
  assert.match(sitemap, /getLiveLocationSlugs/);
  assert.match(sitemap, /regionSlugs\.add\(region\.slug\)/);
  assert.match(sitemap, /activeProductSellerIds/);
});

test("stale private landing URLs are crawlable only to read noindex, while nested private routes stay blocked", () => {
  for (const path of ["../src/app/workspace/layout.tsx", "../src/app/seller/layout.tsx", "../src/app/signup/layout.tsx"]) {
    const routeLayout = read(path);
    assert.match(routeLayout, /robots: \{ index: false, follow: false \}/, "Missing noindex metadata in " + path);
  }
  for (const path of ["../src/app/settings/layout.tsx"]) {
    const routeLayout = read(path);
    assert.match(routeLayout, /robots: \{ index: false, follow: false \}/, "Missing noindex metadata in " + path);
  }
  assert.match(robots, /"\/workspace\/"/);
  assert.match(robots, /"\/seller\/"/);
  assert.match(robots, /"\/settings\/"/);
});


test("public FAQ is a standalone source of current marketplace guidance, independent of AI Support", () => {
  const faq = read("../src/app/faq/page.tsx");
  const editorial = read("../src/components/PublicEditorialPage.tsx");
  const aiSupport = read("../src/app/support/ai/page.tsx");
  assert.match(faq, /FrequentlyAskedQuestionsPage/);
  assert.match(faq, /const faqs = \[/);
  assert.match(faq, /Vendor registration is automatically approved/);
  assert.match(faq, /product listings remain pending review/);
  assert.match(faq, /Phone OTP verification is not required for ordinary account registration/);
  assert.match(faq, /GH₵40/);
  assert.match(faq, /GH₵85/);
  assert.match(faq, /GH₵960/);
  assert.match(faq, /new URL\("\/faq", siteUrl\)/);
  assert.doesNotMatch(faq, /PublicEditorialPage/);
  assert.doesNotMatch(editorial, /faq: \{/);
  assert.doesNotMatch(aiSupport, /support-faq-heading|Frequently asked questions/);
  assert.match(aiSupport, /Kejetia AI Support/);
});
