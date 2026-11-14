import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sitemapPath = new URL("../src/app/sitemap.ts", import.meta.url);

test("public sitemap route exists and does not publish private account or operations paths", () => {
  assert.equal(existsSync(sitemapPath), true);
  const sitemap = read("../src/app/sitemap.ts");
  assert.match(sitemap, /export default function sitemap\(\): MetadataRoute\.Sitemap/);
  assert.match(sitemap, /https:\/\/kejetiaonlinemall\.com/);
  assert.match(sitemap, /path: "\/"/);
  assert.match(sitemap, /path: "\/seller-guide"/);
  assert.doesNotMatch(sitemap, /path: "\/(account|checkout|orders|workspace|super-admin)(\/|")/);
});

test("origin middleware uses one exact environment-configured staging hostname", () => {
  const middleware = read("../src/middleware.ts");
  const envExample = read("../.env.example");
  assert.match(middleware, /process\.env\.DIRECT_STAGING_HOST\?\.trim\(\)\.toLowerCase\(\)/);
  assert.match(middleware, /DIRECT_STAGING_HOST &&/);
  assert.match(middleware, /requestHost === DIRECT_STAGING_HOST/);
  assert.match(middleware, /request\.nextUrl\.hostname\.toLowerCase\(\) === DIRECT_STAGING_HOST/);
  assert.doesNotMatch(middleware, /DIRECT_STAGING_HOST = "kejetia-market-pr-\d+\.onrender\.com"/);
  assert.match(envExample, /DIRECT_STAGING_HOST=/);
});

test("unread notification count is calculated over all unread records, not only the latest 100", () => {
  const notifications = read("../src/app/api/notifications/route.ts");
  assert.match(notifications, /\.limit\(100\)/);
  assert.match(notifications, /countDocuments\(\{[\s\S]*?read: \{ \$ne: true \}[\s\S]*?\}\)/);
  assert.doesNotMatch(notifications, /notifications\.filter\(\(notification\) => notification\.read !== true\)/);
});

test("unknown stock is excluded from in-stock filtering and cannot be added to cart", () => {
  const catalogueApi = read("../src/app/api/products/route.ts");
  const homepage = read("../src/app/HomePageClient.tsx");
  assert.match(catalogueApi, /stockStatus === "in-stock"[\s\S]*?\$and: \[\{ \$isNumber: "\$stock" \}, \{ \$gt: \[ "\$stock", 0 \] \}\]/);
  assert.match(homepage, /stockStatus === "in-stock" \? typeof stock === "number" && Number\.isSafeInteger\(stock\) && stock > 0/);
  assert.match(homepage, /Check stock/);
  assert.match(homepage, /disabled=\{typeof productRecord\.stock !== "number" \|\| !Number\.isSafeInteger\(productRecord\.stock\) \|\| productRecord\.stock < 1\}/);
});

test("new orders and fee disclosures use the 3.7% uniform commission", () => {
  const payments = read("../src/lib/payments.ts");
  const adminSettings = read("../src/app/api/admin/settings/route.ts");
  const terms = read("../src/app/terms/page.tsx");
  const pricingDocs = read("../docs/KEJETIA_MARKET_PRICING.md");
  assert.match(payments, /DEFAULT_PLATFORM_FEE_BPS = 370/);
  assert.match(adminSettings, /platformFeePercent: 3\.7/);
  assert.match(terms, /3\.7% of eligible merchandise value/);
  assert.match(pricingDocs, /3\.7% \(370 basis points\)/);
});

test("scheduled account deletion removes private identity files or defers the purge", () => {
  const purge = read("../src/app/api/cron/purge-scheduled-account-deletions/route.ts");
  const deleteObjects = purge.indexOf("new DeleteObjectCommand");
  const anonymize = purge.indexOf('const anonymizedEmail = `deleted+${sellerId}@account.invalid`');
  assert.ok(deleteObjects >= 0, "purger must remove private identity objects");
  assert.ok(anonymize > deleteObjects, "document cleanup must run before account anonymization");
  assert.match(purge, /identity_document_storage_unavailable/);
  assert.match(purge, /identity_document_storage_delete_failed/);
  assert.match(purge, /action: "deletion_purge_deferred"/);
  assert.match(purge, /await storage\.send\(new DeleteObjectCommand\(\{ Bucket: bucket, Key \}\)\)/);
});

test("authentication wallpaper uses a portable asset path shared by the auth styles", () => {
  const globalStyles = read("../src/app/globals.css");
  const storefrontStyles = read("../src/app/pro-storefront.css");
  const sellerStyles = read("../src/app/seller-registration-responsive.css");
  assert.equal(existsSync(new URL("../public/auth-wallpaper.png", import.meta.url)), true);
  assert.match(globalStyles, /url\("\/auth-wallpaper\.png"\)/);
  assert.match(storefrontStyles, /url\("\/auth-wallpaper\.png"\)/);
  assert.match(sellerStyles, /url\("\/auth-wallpaper\.png"\)/);
  for (const source of [globalStyles, storefrontStyles, sellerStyles]) {
    assert.doesNotMatch(source, /Sign_in%3Aup_Background_wallpaper/);
  }
});

test("main orange controls and brand lockup use the shared brand token", () => {
  const globalStyles = read("../src/app/globals.css");
  const storefrontStyles = read("../src/app/pro-storefront.css");
  const lockupStyles = read("../src/app/kejetia-brand-lockup.css");
  assert.match(globalStyles, /--brand-orange:#E05700/);
  assert.match(globalStyles, /--market-orange:var\(--brand-orange\)/);
  assert.match(storefrontStyles, /--pro-orange: var\(--brand-orange\)/);
  assert.match(storefrontStyles, /--brand-orange-bright: var\(--brand-orange\)/);
  assert.match(lockupStyles, /color: var\(--brand-orange, #E05700\) !important/);
});
