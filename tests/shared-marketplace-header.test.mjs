import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
const shared = await readFile(new URL("../src/components/MarketplaceHeaderFrame.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/marketplace-header-frame.css", import.meta.url), "utf8");
test("storefront and Jobs use the same shared header frame and responsive layout slots", () => {
 assert.match(home, /<MarketplaceHeaderFrame>/);
 assert.match(jobs, /<header className="header jobs-header-shell">[\\s\\S]*?<MarketplaceHeaderFrame>/);
 assert.match(shared, /marketplace-header-frame/);
 for (const slot of ["workspace-menu-row", "brand-logo-link", "search-bar kejetia-ai-search-bar", "header-filter-wrap", "header-actions"]) {
   assert.ok(home.includes(slot), `Storefront is missing ${slot}`);
   assert.ok(jobs.includes(slot), `Jobs is missing ${slot}`);
 }
});
test("shared header handles 320px phones, mobile dropdowns, tablet and desktop without nested grid wrappers", () => {
 assert.match(css, /@media \(max-width:760px\)/);
 assert.match(css, /@media \(max-width:360px\)/);
 assert.match(css, /@media \(min-width:761px\) and \(max-width:1099px\)/);
 assert.match(css, /grid-template-areas:"menu logo filter" "search search search" "actions actions actions"/);
 assert.match(css, /max-height:70vh/);
});
test("Jobs keeps context-specific job filters while using shared account routes", () => {
 assert.match(jobs, /Filter jobs/);
 assert.match(jobs, /\/account\?returnTo=/);
 assert.match(jobs, /\/messages/);
 assert.match(jobs, /notifications=1/);
 assert.match(jobs, /fetch\("\/api\/auth\/me", \{ cache: "no-store", credentials: "same-origin" \}\)/);
 assert.doesNotMatch(jobs.slice(jobs.indexOf("const loadDrafts"), jobs.indexOf("const loadJobs")), /setSignedIn/);
});
