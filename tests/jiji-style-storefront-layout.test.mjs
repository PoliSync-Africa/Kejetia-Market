import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Mall and Jobs use the approved left-filter, right-listings storefront layout", async () => {
  const [mall, mallCss, jobs, jobsCss] = await Promise.all([
    readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8"),
  ]);

  assert.match(mall, /className="marketplace-browse-layout"/);
  assert.match(mall, /className="marketplace-filter-sidebar" aria-label="Filter products"/);
  assert.match(mall, /className="marketplace-browse-main"/);
  assert.match(mall, /All categories/);
  assert.match(mall, /Apply Filters/);
  assert.match(mallCss, /grid-template-columns:320px minmax\(0,1fr\)!important/);
  assert.match(mallCss, /\.marketplace-filter-sidebar[\s\S]*?background:#fff!important/);
  assert.match(mallCss, /@media \(max-width:760px\)[\s\S]*?marketplace-browse-layout\s*\{ grid-template-columns:minmax\(0,1fr\)!important/);
  assert.match(mallCss, /marketplace-browse-main \.product-grid \{ grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);

  assert.match(jobs, /className="jobs-results-layout jobs-marketplace-browse-layout"/);
  assert.match(jobs, /className="jobs-filter-sidebar" aria-label="Filter jobs"/);
  assert.match(jobs, /className="jobs-main-column"/);
  assert.doesNotMatch(jobs, /className="jobs-main-column"><div className="jobs-main-column"/);
  assert.doesNotMatch(jobs, /className="jobs-filter-panel"/);
  assert.match(jobsCss, /grid-template-columns:320px minmax\(0,1fr\)!important/);
  assert.match(jobsCss, /jobs-vacancy-grid \{ display:grid!important; grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(jobsCss, /@media \(max-width:760px\)[\s\S]*?jobs-marketplace-browse-layout \{ width:calc\(100% - 24px\)!important; margin:12px auto 22px!important; grid-template-columns:minmax\(0,1fr\)!important/);
});
