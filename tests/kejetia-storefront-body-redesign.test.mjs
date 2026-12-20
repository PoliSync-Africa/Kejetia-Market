import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const scope = "main.storefront-rebuild-v1:not(#kejetia-legacy):not(#kejetia-body-legacy)";
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const rule = (css, selector) => {
  const match = css.match(new RegExp(`${escapeRegExp(`${scope} ${selector}`)}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `missing rule for ${selector}`);
  return match[1];
};

async function demoProducts() {
  const api = await read("../src/app/api/products/route.ts");
  const start = api.indexOf("const DEMO_CATALOGUE_TEMPLATES");
  const end = api.indexOf("function demoCatalogueResponse");
  assert.ok(start > 0 && end > start);
  const source = api.slice(start, end).replace(": DemoCatalogueTemplate[]", "");
  return new Function(`${source}; return DEMO_CATALOGUE_PRODUCTS;`)();
}

test("the redesign layer loads last so it is the single authority for the storefront body", async () => {
  const layout = await read("../src/app/layout.tsx");
  const imports = [...layout.matchAll(/^import "\.\/([^"]+\.css)";$/gm)].map((match) => match[1]);
  const storefrontLayer = imports.indexOf("storefront-body-redesign.css");
  // Only the authentication/administration layer and the phone-only layers may
  // follow it; those are scoped to sign-in/admin screens and to the mobile
  // storefront, and never touch the desktop or tablet storefront body.
  assert.deepEqual(imports.slice(storefrontLayer), ["storefront-body-redesign.css", "auth-admin-redesign.css", "mobile/mobile.css", "mobile-storefront.css", "kejetia-updates-20261220.css"]);
});

test("header menus paint above the grey category bar and its orange Categories button", async () => {
  const css = await read("../src/app/storefront-body-redesign.css");
  const headerRow = Number(rule(css, ".header > .header-main").match(/z-index: (\d+) !important/)[1]);
  const categoryBar = Number(rule(css, ".header > .trust-strip.kejetia-benefits-strip").match(/z-index: (\d+) !important/)[1]);
  assert.ok(headerRow > categoryBar, "workspace, notification and account menus must open over the category bar");
});

test("both announcement strips use white text and show previous and next arrows", async () => {
  const css = await read("../src/app/storefront-body-redesign.css");
  assert.match(css, /\.market-announcement-lane-primary \.market-announcement-promo-copy strong,[\s\S]*?\{ color: #FFFFFF !important; \}/);
  assert.match(css, /\.market-announcement-lane-services \.market-announcement-service-detail,[\s\S]*?\{ color: #FFFFFF !important; \}/);
  assert.match(css, /\.market-announcement-lane-primary \.market-announcement-step,\s*[^{]*\.market-announcement-lane-services \.market-announcement-step \{ display: inline-flex !important; \}/);
});

test("product card contact buttons are compact: WhatsApp, Call and Message green", async () => {
  const css = await read("../src/app/storefront-body-redesign.css");
  assert.match(rule(css, ".product-grid .product-card .product-card-actions > button"), /height: 30px !important/);
  assert.match(css, /\.product-whatsapp-button,\s*[^{]*\.product-call-button \{ border-color: #168447 !important; background: #168447 !important; color: #FFFFFF !important; \}/);
  assert.match(rule(css, ".product-grid .product-card .product-details-button"), /background: #168447 !important; color: #FFFFFF !important/);
});

test("cards show View details and Contact vendor; the product view keeps the WhatsApp, Call and Message handlers", async () => {
  const home = await read("../src/app/HomePageClient.tsx");
  // Owner decision of 20 Dec 2026: no contact buttons on storefront cards.
  assert.doesNotMatch(home, /product-whatsapp-button|product-call-button|product-details-button/);
  assert.match(home, /className="product-card-link-details"[^>]*onClick=\{\(event\) => \{ event\.stopPropagation\(\); openProductDetails\(false\); \}\}>View details</);
  assert.match(home, /className="product-card-link-contact"[^>]*onClick=\{\(event\) => \{ event\.stopPropagation\(\); openProductDetails\(true\); \}\}>Contact vendor</);
  assert.match(home, /onClick=\{\(\) => void contactSellerOnWhatsApp\(detail\)\}/);
  assert.match(home, /onClick=\{\(\) => void callSeller\(detail\)\}/);
  assert.match(home, /href=\{"\/messages\?productId=" \+ encodeURIComponent\(detail\.id\)\}/);
});

test("the footer is visible on the homepage", async () => {
  const css = await read("../src/app/storefront-body-redesign.css");
  assert.match(rule(css, "> footer.kejetia-approved-footer"), /display: block !important/);
});

test("demo catalogue has at most 10 labelled samples with no real seller contact details", async () => {
  const products = await demoProducts();
  assert.ok(products.length > 0 && products.length <= 10);
  assert.equal(new Set(products.map((product) => product._id)).size, products.length);
  for (const product of products) {
    assert.ok(product.name.startsWith("DEMO — "), "every sample is labelled as a demo");
    assert.match(product.seller, /demo only/i, "the storefront's demo guard must recognise the seller");
    assert.equal(product.sellerName, "Demo only");
    assert.equal(product.sellerBusinessVerified, false);
    assert.equal(product.rating, 0);
    assert.equal(product.reviews, 0);
    assert.equal(product.badge, "Demo");
    assert.match(product.description, /^Demo listing\. .+ Not a real product for sale\.$/);
    assert.ok(Number.isFinite(product.price) && product.price > 0);
    assert.ok(!("previousPrice" in product) || product.previousPrice > product.price);
    assert.doesNotMatch(JSON.stringify(product), /\+?233\d{6,}|\b0\d{9}\b|wa\.me|tel:|@[a-z0-9-]+\.[a-z]{2,}/i);
  }
});

test("demo catalogue exercises the real listing states: discount, featured and sold out", async () => {
  const products = await demoProducts();
  assert.ok(products.some((product) => "previousPrice" in product));
  assert.ok(products.some((product) => product.featured === true));
  assert.ok(products.some((product) => product.stock === 0));
  assert.ok(products.some((product) => product.sizes.length > 0));
});
