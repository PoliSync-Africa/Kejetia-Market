import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Mall homepage hero and category carousels remain visible above the listings", async () => {
  const [css, mall] = await Promise.all([read("../src/app/globals.css"), read("../src/app/HomePageClient.tsx")]);
  assert.doesNotMatch(css, /\.fresh-home-hero,\s*html body main:has\(#products\.product-section\) \.category-rail[\s\S]{0,200}display:none!important/);
  assert.match(mall, /className="fresh-home-hero"/);
  assert.match(mall, /className="category-rail"/);
});

test("Jobs restores the grey category rail without hiding it route-wide", async () => {
  const [css, jobs] = await Promise.all([read("../src/app/jobs/jobs-modern.css"), read("../src/app/jobs/page.tsx")]);
  assert.doesNotMatch(css, /body:has\(main\.jobs-page\) :is\([^)]*\.category-rail\)\s*\{\s*display:\s*none\s*!important;?\s*\}/);
  assert.match(jobs, /className="jobs-category-rail" aria-label="Browse jobs by category"/);
  assert.match(jobs, /JOB_CATEGORIES\.map\(category => <button/);
  assert.match(css, /\.jobs-category-rail-inner[^}]*touch-action:pan-x pan-y/s);
});

test("Filtering is available only in the persistent sidebars, not duplicated in the top header", async () => {
  const [mall, jobs] = await Promise.all([
    read("../src/app/HomePageClient.tsx"),
    read("../src/app/jobs/page.tsx"),
  ]);
  assert.match(mall, /className="marketplace-filter-sidebar" aria-label="Filter products"/);
  assert.match(jobs, /className="jobs-filter-sidebar" aria-label="Filter jobs"/);
  const [mallCss, jobsCss] = await Promise.all([read("../src/app/globals.css"), read("../src/app/jobs/jobs-modern.css")]);
  assert.match(mallCss, /\.marketplace-header-frame \.header-filter-wrap \{ display:none !important; \}/);
  assert.match(jobsCss, /\.marketplace-header-frame \.jobs-header-filter-wrap \{ display:none !important; \}/);
});

test("Mall and Jobs sidebar filter sections are natively expandable and keyboard accessible", async () => {
  const [mall, jobs] = await Promise.all([
    read("../src/app/HomePageClient.tsx"),
    read("../src/app/jobs/page.tsx"),
  ]);
  assert.match(mall, /<details[^>]*className="marketplace-filter-group"/);
  assert.match(jobs, /<details[^>]*className="jobs-filter-group"/);
  assert.match(mall, /<summary/);
  assert.match(jobs, /<summary/);
});

test("touch carousels retain horizontal gestures and explicit accessible controls", async () => {
  const [mall, css] = await Promise.all([
    read("../src/app/HomePageClient.tsx"),
    read("../src/app/globals.css"),
  ]);
  assert.match(mall, /className="fresh-home-pair"/);
  assert.match(mall, /onPointerDown=/);
  assert.match(mall, /onPointerUp=/);
  assert.match(css, /\.category-rail-track[^}]*touch-action:\s*pan-x\s+pan-y/);
});
