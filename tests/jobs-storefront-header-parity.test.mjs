import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const jobs = await readFile(new URL("../src/app/jobs/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/app/jobs/jobs-modern.css", import.meta.url), "utf8");
const storefront = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("Jobs header reuses the storefront announcement components and official wordmark", () => {
  assert.match(storefront, /<MarketplaceAnnouncementMarquee\s+label="Marketplace announcements"/);
  assert.match(jobs, /<MarketplaceAnnouncementMarquee\s+label="Marketplace announcements"/);
  assert.match(jobs, /<MarketplaceAnnouncementPanel[\s\S]*?label="Marketplace services"/);
  assert.match(jobs, /src="\/kejetia-market-logo-1140\.webp"/);
  assert.match(jobs, /brand-logo-link/);
});

test("Jobs header exposes the storefront control labels, symbols, and menu interactions", () => {
  for (const label of ["Filter", "English", "Support", "Notifications", "Messages", "Sign in"]) {
    assert.ok(jobs.includes(label), `Expected Jobs header to retain the ${label} control label`);
  }
  assert.match(jobs, /className="header-filter-button"/);
  assert.match(jobs, /className="storefront-language-button"/);
  assert.match(jobs, /className="header-support-action"/);
  assert.match(jobs, /className="notification-trigger"/);
  assert.match(jobs, /className="messages-header-action"/);
  assert.match(jobs, /className="account-header-action"/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("workspace"\)\}/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("filter"\)\}/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("language"\)\}/);
  assert.match(jobs, /onMouseEnter=\{\(\) => setHeaderPopover\("support"\)\}/);
  assert.match(jobs, /event\.key === "Escape"/);
});

test("Jobs header preserves compact desktop and stacked mobile layouts with reduced-motion support", () => {
  assert.match(css, /\.jobs-mall-header\.header-main[\s\S]*?grid-template-columns: 40px 130px minmax\(220px, 1fr\) auto auto/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.jobs-mall-header\.header-main[\s\S]*?grid-template-columns: 32px minmax\(0, 1fr\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.jobs-announcement \.market-announcement-lane-services/);
});
