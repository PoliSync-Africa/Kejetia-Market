import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

function relativeLuminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const channels = hex.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("homepage category chips and arrows use WCAG AA contrast-safe brand colors", async () => {
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const styles = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const approved = await readFile(new URL("../src/app/approved-brand-orange.css", import.meta.url), "utf8");
  const brandOrangeContrast = globals.match(/--brand-orange-contrast:\s*(#[0-9a-f]{6})/i)?.[1];

  assert.ok(brandOrangeContrast, "shared accessible orange token is defined");
  assert.match(approved, /\.category-rail \.category-rail-card:hover,[\s\S]*?background: #F36F21 !important;[\s\S]*?color: #202124 !important;/i);
  assert.match(approved, /\.category-rail \.category-rail-card\.active[\s\S]*?background: #F36F21 !important;[\s\S]*?color: #202124 !important;/i);
  assert.match(globals, /\.category-rail-arrow/);
  assert.match(globals, /\.category-rail-card:focus-visible/);

  for (const background of [brandOrangeContrast, "#7f3709", "#963700"]) {
    assert.ok(contrastRatio("#ffffff", background) >= 4.5, `white text must reach 4.5:1 on ${background}`);
  }
  assert.ok(contrastRatio(brandOrangeContrast, "#ffffff") >= 4.5, "category arrows must reach 4.5:1 on white");
});

test("homepage supporting copy has readable contrast on the paper and white surfaces", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

  assert.match(styles, /html body \.hero-copy > p,[\s\S]*?html body \.hero-proof\s*\{[^}]*color:\s*#596057\s*!important;/i);
  assert.match(styles, /html body \.hero-note small\s*\{[^}]*color:\s*#555b52\s*!important;/i);
  assert.ok(contrastRatio("#596057", "#fbf8f2") >= 4.5);
  assert.ok(contrastRatio("#555b52", "#ffffff") >= 4.5);
});


test("seller registration review-time notice meets WCAG AA contrast", async () => {
  const page = await readFile(new URL("../src/app/seller/registration-complete/page.tsx", import.meta.url), "utf8");
  const foreground = "#963700";
  const background = "#fff1e8";

  assert.match(page, /background:\s*"#fff1e8"/i);
  assert.match(page, /fontWeight:\s*800,\s*color:\s*"#963700"/i);
  assert.ok(
    contrastRatio(foreground, background) >= 4.5,
    "Estimated review time text must meet WCAG AA contrast against its card background",
  );
});
