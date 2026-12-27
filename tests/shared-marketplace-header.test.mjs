import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
const shared = await readFile(new URL("../src/components/MarketplaceHeader.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/marketplace-header-frame.css", import.meta.url), "utf8");
const messagesLink = await readFile(new URL("../src/components/MarketplaceMessagesLink.tsx", import.meta.url), "utf8");
test("storefront and Jobs render the same shared header component and responsive layout slots", () => {
 assert.match(home, /<MarketplaceHeader>/);
 assert.match(jobs, /<MarketplaceHeader className="jobs-header-shell">/);
 assert.match(home, /import MarketplaceHeader from "@\/components\/MarketplaceHeader"/);
 assert.match(jobs, /import MarketplaceHeader from "@\/components\/MarketplaceHeader"/);
 assert.match(shared, /className=\{"header " \+ className \+ " marketplace-header-frame"\}/);
 assert.doesNotMatch(shared, /<div className="marketplace-header-frame">\{children\}<\/div>/);
 assert.match(shared, /marketplace-header-frame/);
 assert.doesNotMatch(home, /MarketplaceHeaderFrame/);
 assert.doesNotMatch(jobs, /MarketplaceHeaderFrame/);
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
 assert.match(css, /marketplace-header-frame \.jobs-announcement\.market-announcement-carousel/);
 assert.match(css, /grid-template-columns:minmax\(0, 2fr\) minmax\(300px, 1fr\)/);
 assert.match(css, /jobs-mall-header-links/);
 assert.match(css, /market-announcement-lane-services/);
});
test("Jobs keeps context-specific job filters while using shared account routes", () => {
 assert.match(jobs, /Filter jobs/);
 assert.match(jobs, /\/account\?returnTo=/);
 assert.match(jobs, /MarketplaceMessagesLink/);
 assert.match(messagesLink, /authenticated \? "\/messages" : "\/account\?returnTo=%2Fmessages"/);
 assert.match(jobs, /notifications=1/);
 assert.match(jobs, /useMarketplaceSession\(\)/);
 assert.match(jobs, /const signedIn: boolean \| null = sessionLoading \? null : isAuthenticated/);
 assert.doesNotMatch(jobs.slice(jobs.indexOf("const loadDrafts"), jobs.indexOf("const loadJobs")), /setSignedIn/);
});

test("Jobs exposes the same account identity and core Mall actions", () => {
 assert.match(jobs, /profilePhotoUrl, fullName/);
 assert.match(jobs, /className="header-profile-photo"/);
 assert.match(jobs, /className="account-avatar-fallback"/);
 assert.match(jobs, /className="[^"]*\\bjobs-saved-action\\b/);
 assert.match(jobs, /\/?saved=1/);
 assert.match(jobs, /\/?notifications=1/);
 assert.match(jobs, /MarketplaceMessagesLink authenticated=\{signedIn === true\}/);
 assert.match(jobs, /\/account\?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile/);
});
