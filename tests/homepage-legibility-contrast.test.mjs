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

test("homepage category controls use the approved orange with WCAG AA readable text", async () => {
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const approved = await readFile(new URL("../src/app/approved-brand-orange.css", import.meta.url), "utf8");
  const brandOrangeContrast = globals.match(/--brand-orange-contrast:\s*(#[0-9a-f]{6})/i)?.[1];

  assert.ok(brandOrangeContrast, "shared contrast token is defined");
  assert.match(approved, /--brand-orange:\s*#F36F21/);
  assert.match(approved, /\.category-rail \.category-rail-card:hover,[\s\S]*?background: #F36F21 !important;[\s\S]*?color: #202124 !important;/i);
  assert.match(approved, /\.category-rail \.category-rail-card\.active[\s\S]*?background: #F36F21 !important;[\s\S]*?color: #202124 !important;/i);
  assert.match(globals, /\.category-rail-arrow/);
  assert.match(globals, /\.category-rail-card:focus-visible/);
  assert.ok(contrastRatio("#202124", "#F36F21") >= 4.5, "dark text must reach 4.5:1 on approved orange");
  assert.ok(contrastRatio(brandOrangeContrast, "#ffffff") >= 4.5, "category arrows must reach 4.5:1 on white");
});

test("homepage supporting copy has readable contrast on the paper and white surfaces", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

  assert.match(styles, /html body \.hero-copy > p,[\s\S]*?html body \.hero-proof\s*\{[^}]*color:\s*#596057\s*!important;/i);
  assert.match(styles, /html body \.hero-note small\s*\{[^}]*color:\s*#555b52\s*!important;/i);
  assert.ok(contrastRatio("#596057", "#fbf8f2") >= 4.5);
  assert.ok(contrastRatio("#555b52", "#ffffff") >= 4.5);
});

test("seller registration review notice uses a neutral readable foreground on the brand tint", async () => {
  const page = await readFile(new URL("../src/app/seller/registration-complete/page.tsx", import.meta.url), "utf8");
  const foreground = "#202124";
  const background = "#FFF4ED";

  assert.match(page, /background:\s*"#FFF4ED"/i);
  assert.match(page, /fontWeight:\s*800,\s*color:\s*"#202124"/i);
  assert.ok(contrastRatio(foreground, background) >= 4.5);
});
