import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Shopping Mall and Jobs share the same approved footer, support menu, and mobile navigation", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
  const footer = await readFile(new URL("../src/components/MarketplaceFooter.tsx", import.meta.url), "utf8");
  const support = await readFile(new URL("../src/components/MarketplaceSupportMenu.tsx", import.meta.url), "utf8");
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

  assert.match(home, /import MarketplaceFooter from "@\/components\/MarketplaceFooter"/);
  assert.match(jobs, /import MarketplaceFooter from "@\/components\/MarketplaceFooter"/);
  assert.match(home, /<MarketplaceFooter\b/);
  assert.match(jobs, /<MarketplaceFooter\b/);

  assert.match(home, /<MarketplaceSupportMenu\b/);
  assert.match(jobs, /<MarketplaceSupportMenu\b/);
  assert.match(support, /aria-label="Kejetia customer support"/);
  assert.match(support, /Support centre/);
  assert.match(support, /Email support/);
  assert.match(support, /Chat on WhatsApp/);

  assert.match(jobs, /<MobileServicesFooter \/>/);
  assert.match(jobs, /<MobileBottomNav signedIn=\{signedIn === true\} \/>/);

  assert.match(footer, /<footer id="help" className="footer footer-premium kejetia-approved-footer">/);
  assert.match(globals, /html body main\.jobs-page > footer\.kejetia-approved-footer/);
});
