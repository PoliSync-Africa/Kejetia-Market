import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const catalogueRoute = read("../src/app/api/products/route.ts");
const storefront = read("../src/app/HomePageClient.tsx");
const storefrontStyles = read("../src/app/pro-storefront.css");
const footerStyles = read("../src/app/footer-fixes.css");

test("public catalogue supports bounded deterministic pagination", () => {
  assert.match(catalogueRoute, /rawOffset = Number\(request\.nextUrl\.searchParams\.get\("offset"\)/);
  assert.match(catalogueRoute, /Math\.min\(MAX_CATALOGUE_OFFSET, Math\.floor\(rawOffset\)\)/);
  assert.match(catalogueRoute, /\$skip:\s*offset/);
  assert.match(catalogueRoute, /\$limit:\s*limit \+ 1/);
  assert.match(catalogueRoute, /const hasMore = pageItems\.length > limit/);
  assert.match(catalogueRoute, /pagination:\s*\{\s*offset, limit, hasMore, nextOffset:/);
  assert.match(catalogueRoute, /matchingPublicStoreIds/);
  assert.match(catalogueRoute, /profile\.publishStoreName === true/);
});

test("storefront searches against the API and can progressively load more catalogue pages", () => {
  assert.match(storefront, /function buildCatalogueQuery\(/);
  assert.match(storefront, /params\.set\("q", query\)/);
  assert.match(storefront, /refreshCatalogueWithFilters\(\)/);
  assert.match(storefront, /function buildCatalogueQuery\(searchValue: string, category: string, businessType: string, filters: CatalogueQueryFilters/);
  assert.match(storefront, /setCatalogueHasMore\(payload\.pagination\?\.hasMore === true\)/);
  assert.match(storefront, /async function loadMoreProducts\(\)/);
  assert.match(storefront, /params\.set\("offset", String\(catalogueOffset\)\)/);
  assert.match(storefront, /className="catalogue-pagination"/);
  assert.match(storefront, /Load more products/);
  assert.match(storefrontStyles, /\.catalogue-pagination/);
});

test("products without reviews are not shown with artificial zero-star scores", () => {
  assert.match(storefront, /rating-unrated/);
  assert.match(storefront, /No customer reviews yet/);
  assert.match(storefront, /New listing/);
  assert.doesNotMatch(storefront, /className="review-form"/);
  assert.doesNotMatch(storefront, /Reviews added here are a local preview/);
  assert.doesNotMatch(storefront, /reviewsByProduct/);
  assert.doesNotMatch(storefront, /cartTotal/);
  assert.doesNotMatch(storefront, /Open cart:|product-card-add|ShoppingCart|cartCount/);
});


const publicProduct = read("../src/lib/public-product.ts");

test("advanced catalogue filters are validated and applied before pagination", () => {
  for (const parameter of ["brand", "minPrice", "maxPrice", "minRating", "stockStatus", "dealsOnly", "sort"]) {
    assert.ok(catalogueRoute.includes(`searchParams.get("${parameter}")`), `API should read ${parameter}`);
  }
  assert.match(catalogueRoute, /Minimum price cannot exceed maximum price/);
  assert.match(catalogueRoute, /Minimum rating must be between 0 and 5/);
  assert.match(catalogueRoute, /__effectivePrice/);
  assert.match(catalogueRoute, /__hasDiscount/);
  assert.match(catalogueRoute, /pipeline\.push\(\{\s*\$facet:/);
  assert.match(catalogueRoute, /total:\s*\[\{\s*\$count:\s*"total"/);
  assert.match(catalogueRoute, /offset \+ limit < MAX_CATALOGUE_OFFSET/);
});

test("catalogue responses include approved seller type without leaking private store names or SKUs", () => {
  assert.doesNotMatch(publicProduct, /"sku"/);
  assert.match(publicProduct, /"sellerBusinessType"/);
  assert.match(catalogueRoute, /sellerBusinessType:\s*sellerProfiles\.get\(String\(item\.sellerId\)\)\?\.businessType/);
  assert.match(catalogueRoute, /profile\.publishStoreName === true/);
  assert.match(catalogueRoute, /seller: sellerDisplayName/);
});

test("storefront trusts the server-calculated effective price and never applies a second seller discount", () => {
  assert.match(storefront, /The catalogue API supplies the canonical effective price after seller/);
  assert.match(storefront, /const price = Number\.isFinite\(product\.price\) \? Math\.max\(0, product\.price\) : 0/);
  assert.match(storefront, /const discountPercent = previousPrice > price \? Math\.round\(\(1 - price \/ previousPrice\) \* 10000\) \/ 100 : 0/);
  assert.doesNotMatch(storefront, /const sellerPercent = Number\.isFinite\(product\.discountPercent\)/);
});

test("public catalogue search and product details do not expose seller SKUs", () => {
  assert.doesNotMatch(catalogueRoute, /baseFilter\.\$or = \["name", "description", "category", "brand", "sku"\]/);
  assert.doesNotMatch(storefront, /p\.sku \|\|/);
  assert.doesNotMatch(storefront, /detail\.sku/);
});

test("brand facets and result counts span the eligible catalogue, not only the visible page", () => {
  assert.match(catalogueRoute, /responsePayload\.brands = brands/);
  assert.match(catalogueRoute, /pagination:\s*\{\s*offset, limit, hasMore, nextOffset: hasMore \? nextOffset : null, total\s*\}/);
  assert.match(storefront, /const \[catalogueBrands, setCatalogueBrands\] = useState<string\[]>\(\[\]\)/);
  assert.match(storefront, /setCatalogueTotal\(Math\.max\(0, payload\.pagination\.total\)\)/);
  assert.match(storefront, /const availableBrands = catalogueBrands/);
  assert.match(storefront, /visualMatches !== null \? filtered\.length : catalogueTotal/);
});

test("desktop and mobile filter panels submit filter values to the server", () => {
  for (const parameter of ["brand", "minPrice", "maxPrice", "minRating", "stockStatus", "dealsOnly", "sort"]) {
    assert.match(storefront, new RegExp(`params\\.set\\("${parameter}"`));
  }
  assert.match(storefront, /Apply filters/);
  assert.match(storefront, /refreshCatalogueWithFilters\(\)/);
  assert.match(storefront, /if \(visualMatches === null\) return catalogue/);
  assert.match(storefront, /setSearch\(store\); refreshCatalogueWithFilters\(\{\}, store\)/);
});

test("header seller CTA reaches the dedicated onboarding workflow through its registration route", () => {
  const sellerRegisterRoute = read("../src/app/seller/register/page.tsx");
  assert.match(storefront, /trackClassName="market-announcement-service-track"[\s\S]*?href="\/seller\/register" className="market-announcement-service-action">Register as a vendor/);
  assert.doesNotMatch(storefront, /href="\/seller\/register" className="market-announcement-service-action">Start\s*<ArrowRight/, "homepage vendor registration link must use descriptive link text for search engines");
  assert.match(sellerRegisterRoute, /redirect\("\/seller\/onboarding"\)/);
});


test("homepage footer uses the approved compact marketplace layout and responsive brand marks", () => {
  const footerFile = readFileSync(new URL("../src/components/MarketplaceFooter.tsx", import.meta.url), "utf8");
  const footerStart = footerFile.indexOf('<footer id="help"');
  const footerEnd = footerFile.indexOf("</footer>", footerStart);
  const footerCallIndex = storefront.indexOf("<MarketplaceFooter");
  const disabledGuardStart = storefront.lastIndexOf("{false && (", footerCallIndex);
  const disabledGuardEnd = storefront.indexOf("</>\n      )}", disabledGuardStart);
  assert.ok(footerStart >= 0 && footerEnd > footerStart, "homepage footer markup must exist");
  assert.ok(disabledGuardStart < 0 || disabledGuardEnd < footerCallIndex, "homepage footer must not be inside the disabled legacy storefront guard");
  assert.doesNotMatch(footerFile.slice(footerStart, footerEnd), /action="mailto:[^"]+"[^>]*method="get"/, "newsletter must not use a mailto GET form");
  assert.match(footerFile.slice(footerStart, footerEnd), /kejetia-newsletter-email-link/);
  assert.doesNotMatch(footerFile.slice(footerStart, footerEnd), /className="sr-only"/);
  assert.match(storefront, /<MarketplaceFooter\b/);
  assert.match(footerFile, /className="footer footer-premium kejetia-approved-footer"/);
  assert.match(footerFile, /aria-labelledby="kejetia-footer-customer"/);
  assert.match(footerFile, /aria-labelledby="kejetia-footer-vendors"/);
  assert.match(footerFile, /aria-labelledby="kejetia-footer-payment"/);
  assert.match(footerFile, /aria-labelledby="kejetia-footer-newsletter-title"/);
  assert.doesNotMatch(footerFile, /cdn\.simpleicons\.org/, "footer logos must not load from another website");
  assert.match(footerFile, /<SocialBrandIcon brand="whatsapp"/);
  assert.match(footerFile, /<SocialBrandIcon brand="facebook"/);
  assert.match(footerFile, /<SocialBrandIcon brand="x"/);
  assert.match(footerFile, /<SocialBrandIcon brand="tiktok"/);
  assert.match(footerFile, /<SocialBrandIcon brand="instagram"/);
  assert.match(footerFile, /<SocialBrandIcon brand="linkedin"/);
  assert.match(footerFile, /kejetia-payment-mtn/);
  assert.match(footerFile, /kejetia-payment-telecel/);
  assert.match(footerFile, /kejetia-payment-at/);
  const publicFooter = footerFile.slice(footerStart, footerEnd);
  assert.doesNotMatch(publicFooter, /paystack|flutterwave/i, "the footer must not list Paystack or Flutterwave");
  assert.match(publicFooter, /<PaymentBrandLogo brand="mtn"/);
  assert.match(publicFooter, /<PaymentBrandLogo brand="visa"/);
  assert.match(publicFooter, /<PaymentBrandLogo brand="mastercard"/);
  assert.match(publicFooter, /aria-label="MTN Mobile Money"/);
  assert.match(publicFooter, /aria-label="Telecel Cash"/);
  assert.match(publicFooter, /aria-label="AT Money"/);
  assert.match(publicFooter, /aria-label="Visa"/);
  assert.match(publicFooter, /aria-label="Mastercard"/);
  assert.doesNotMatch(publicFooter, /cdn\.simpleicons\.org\/(visa|mastercard)/);
  assert.match(footerStyles, /\.kejetia-approved-footer/);
  assert.match(footerStyles, /\.kejetia-footer-social-icons/);
  assert.match(footerStyles, /\.kejetia-footer-payments/);
  assert.match(footerStyles, /@media\(max-width:640px\)[\s\S]*?\.kejetia-footer-main/);
});
