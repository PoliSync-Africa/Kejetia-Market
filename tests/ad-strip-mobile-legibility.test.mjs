import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("sponsored strip text remains legible at narrow widths", async () => {
  const css = await readFile(new URL("../src/app/ad-strip.css", import.meta.url), "utf8");

  assert.match(css, /\.strip-tagline\{[^}]*font-size:12px;line-height:1\.4/);
  assert.match(css, /\.strip-ad-slide,\.strip-ad-placeholder\{[^}]*font-size:13px;line-height:1\.45/);
  assert.match(css, /\.strip-ad-label\{font-size:10px;line-height:1\.3/);
  assert.match(css, /@media\(max-width:760px\)\{[^}]*\.strip-tagline\{font-size:12px;line-height:1\.4/);
  assert.match(css, /@media\(max-width:760px\)\{[^}]*\.strip-ad-slide,\.strip-ad-placeholder\{font-size:11px;line-height:1\.4/);
  assert.match(css, /\.strip-ad-label\{font-size:10px;line-height:1\.25/);
});

test("sponsored promotion labels remain visible and secondary text can truncate instead of overflowing", async () => {
  const css = await readFile(new URL("../src/app/ad-strip.css", import.meta.url), "utf8");

  assert.match(css, /\.strip-ad-slide>span:nth-child\(2\)\{overflow:hidden;text-overflow:ellipsis;white-space:nowrap/);
  assert.match(css, /\.strip-ad-label\{[^}]*flex:0 0 auto\}/);
  assert.match(css, /\.strip-ad-dots button\{width:6px;height:6px;min-width:6px;min-height:6px\}/);
});
