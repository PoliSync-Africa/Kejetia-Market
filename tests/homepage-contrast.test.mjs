import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage trust text uses explicit high-contrast foreground colors", async () => {
  const styles = await readFile(new URL("../src/app/pro-storefront.css", import.meta.url), "utf8");
  assert.match(styles, /\.benefit-row b,[\s\S]*?\.trust-inner b\s*\{\s*color:\s*#202a24\s*!important/i);
  assert.match(styles, /\.benefit-row small,[\s\S]*?\.trust-inner small\s*\{\s*color:\s*#555b53\s*!important/i);
});

test("homepage campaign button and floating support label have explicit contrast-safe colors", async () => {
  const styles = await readFile(new URL("../src/app/pro-storefront.css", import.meta.url), "utf8");
  assert.match(styles, /\.button-light\s*\{[^}]*background:\s*#285944\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /\.support-float-label\s*\{[^}]*background:\s*#103d30;[^}]*color:\s*#ffffff\s*!important;/i);
});
