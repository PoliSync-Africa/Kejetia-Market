import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Mall and Jobs keep filtering in expandable sidebars, not duplicate header filter controls", async () => {
  const [mall, jobs, mallCss, jobsCss] = await Promise.all([
    readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8"),
  ]);
  assert.match(mall, /className="marketplace-filter-sidebar"/);
  assert.match(mall, /aria-label="Expand product filters"|aria-label="Collapse product filters"/);
  assert.doesNotMatch(mall, /className="header-filter-wrap"/);
  assert.doesNotMatch(mall, /aria-label="Open product filters"/);
  assert.match(jobs, /className="jobs-filter-sidebar"/);
  assert.match(jobs, /aria-label="Expand job filters"|aria-label="Collapse job filters"/);
  assert.doesNotMatch(jobs, /className="jobs-header-filter-wrap/);
  assert.doesNotMatch(jobs, /aria-label="Open job filters"/);
  assert.match(mallCss, /marketplace-filter-sidebar\[data-expanded="false"\]/);
  assert.match(jobsCss, /jobs-filter-sidebar\[data-expanded="false"\]/);
});

test("Jobs restores a grey category navigation bar below the shared header", async () => {
  const [jobs, css] = await Promise.all([
    readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8"),
  ]);
  assert.match(jobs, /className="jobs-secondary-nav"/);
  for (const label of ["All jobs", "Full-time", "Part-time", "Remote", "Internship", "Contract", "Freelance"]) {
    assert.ok(jobs.includes(label), `Jobs category bar should include ${label}`);
  }
  assert.match(css, /\.jobs-secondary-nav[\s\S]*?background:\s*#66717b\s*!important/);
  assert.match(css, /jobs-secondary-nav[\s\S]*?@media \(max-width:760px\)/);
});

test("Mall category carousel supports previous/next buttons, drag, touch swipe and click selection", async () => {
  const [home, css] = await Promise.all([
    readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(home, /aria-label="Scroll categories backward"/);
  assert.match(home, /aria-label="Scroll categories forward"/);
  assert.match(home, /onPointerDown=\{\(event\) =>/);
  assert.match(home, /onPointerMove=\{\(event\) =>/);
  assert.match(home, /onPointerCancel=/);
  assert.match(home, /onClick=\{\(\) => \{/);
  assert.match(css, /\.category-rail-arrow[\s\S]*?touch-action:manipulation/);
  assert.match(css, /\.category-rail-track[\s\S]*?touch-action:pan-x pan-y/);
});

test("Mall and Jobs share language, support, messages, notification and profile destinations", async () => {
  const [mall, jobs] = await Promise.all([
    readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(mall, /kejetia:language-change/);
  assert.match(jobs, /kejetia:language-change/);
  assert.match(mall, /<MarketplaceSupportMenu/);
  assert.match(jobs, /<MarketplaceSupportMenu/);
  assert.match(mall, /<MarketplaceMessagesLink/);
  assert.match(jobs, /<MarketplaceMessagesLink/);
  assert.match(mall, /notifications=1/);
  assert.match(jobs, /notifications=1/);
  assert.match(mall, /\/account\?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile/);
  assert.match(jobs, /\/account\?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile/);
});
