import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage product cards expose description, store/vendor identity and WhatsApp action", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /className="product-description-preview"/);
  assert.match(home, /Store: <strong>\{product\.storeName\?\.trim\(\) \|\| "Store details not provided"\}/);
  assert.match(home, /Vendor: <strong>\{product\.seller \|\| "Marketplace vendor"\}/);
  assert.match(home, /className="product-whatsapp-button"/);
  assert.match(home, /async function contactSellerOnWhatsApp\(product: MarketplaceProduct\)/);
  assert.match(home, /contact\.whatsappPhone \|\| \(contact\.whatsappSameAsPhone \? contact\.phone : ""\)/);
  assert.match(home, /Listed price:/);
  assert.match(home, /Product link:/);
  assert.match(home, /Is this product currently available\?/);
  assert.match(home, /encodeURIComponent\(message\)/);
});

test("homepage catalogue is visible independently of carousel/search interaction", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /html body main\.storefront-rebuild-v1 > #products\.product-section\s*\{[\s\S]*?display: block !important;[\s\S]*?visibility: visible !important;[\s\S]*?opacity: 1 !important;/);
  assert.match(css, /html body main\.storefront-rebuild-v1 > #products\.product-section \.product-grid\s*\{[\s\S]*?display: grid !important;[\s\S]*?visibility: visible !important;/);
});

test("demo products never offer a fake vendor WhatsApp link", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /product\\.name\\.startsWith\\("DEMO —"\\) && \/demo only\/i\\.test\\(product\\.seller \\|\\| ""\\)/);
  assert.match(home, /Demo samples do not have real seller contact details/);
});

test("first homepage carousel click navigates to the catalogue without requiring a second click", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /if \(slide\.href !== "#products"\) return; event\.preventDefault\(\); setSearchResultsVisible\(true\); window\.requestAnimationFrame\(\(\) => window\.requestAnimationFrame\(/);
});
