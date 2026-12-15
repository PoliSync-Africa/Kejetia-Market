import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage workspace dropdown is rendered inside the hamburger row", () => {
  const homepage = read("../src/app/HomePageClient.tsx");
  const rowStart = homepage.indexOf('<div className="workspace-menu-row">');
  const panelStart = homepage.indexOf('className="workspace-menu-panel workspace-menu-panel-grouped"', rowStart);
  const brandStart = homepage.indexOf('<Link className="brand brand-logo-link', rowStart);

  assert.notEqual(rowStart, -1, "homepage hamburger row should exist");
  assert.notEqual(panelStart, -1, "homepage workspace dropdown should exist");
  assert.notEqual(brandStart, -1, "homepage brand should exist after the hamburger row");
  assert.ok(panelStart > rowStart && panelStart < brandStart,
    "workspace dropdown must appear with the hamburger before the brand");
  const rowClose = homepage.indexOf('\n          </div>\n          <Link className="brand brand-logo-link', rowStart);
  assert.ok(panelStart < rowClose && rowClose < brandStart,
    "workspace dropdown must close inside the hamburger row before the brand");
});

test("desktop homepage dropdown overrides the legacy right-edge positioning", () => {
  const styles = read("../src/app/globals.css");
  const fixStart = styles.lastIndexOf("Homepage workspace menu: anchor the dropdown to the actual hamburger row.");
  assert.notEqual(fixStart, -1, "final homepage-specific alignment override should exist");
  const fix = styles.slice(fixStart);

  assert.match(fix, /@media \(min-width: 761px\)/);
  assert.match(fix, /\.header-main > \.workspace-menu-row\s*\{[\s\S]*?display: flex !important;[\s\S]*?flex: 0 0 44px !important;/,
    "desktop hamburger row must remain visible and retain a stable left anchor");
  assert.match(fix, /\.header-main > \.workspace-menu-row > \.workspace-menu-panel\s*\{[\s\S]*?position: absolute !important;[\s\S]*?left: 0 !important;[\s\S]*?right: auto !important;/);
  assert.match(fix, /top: calc\(100% \+ 8px\) !important;/);
});

test("mobile homepage workspace dropdown stays within the viewport", () => {
  const styles = read("../src/app/globals.css");
  const fixStart = styles.lastIndexOf("Homepage workspace menu: anchor the dropdown to the actual hamburger row.");
  const fix = styles.slice(fixStart);

  assert.match(fix, /@media \(max-width: 760px\)[\s\S]*?\.header-main > \.workspace-menu-row > \.workspace-menu-panel/);
  assert.match(fix, /left: 12px !important;[\s\S]*?right: 12px !important;[\s\S]*?max-height: calc\(100dvh - 120px\) !important;/);
});
