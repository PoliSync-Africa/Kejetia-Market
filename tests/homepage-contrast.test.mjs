import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage trust text uses explicit high-contrast foreground colors", async () => {
  const styles = await readFile(new URL("../src/app/pro-storefront.css", import.meta.url), "utf8");
  assert.match(styles, /\.benefit-row b,[\s\S]*?\.trust-inner b\s*\{\s*color:\s*#202a24\s*!important/i);
  assert.match(styles, /\.benefit-row small,[\s\S]*?\.trust-inner small\s*\{\s*color:\s*#555b53\s*!important/i);
});

test("homepage campaign button and floating WhatsApp label keep explicit accessible colors", async () => {
  const styles = await readFile(new URL("../src/app/pro-storefront.css", import.meta.url), "utf8");
  assert.match(styles, /\.button-light\s*\{[^}]*background:\s*#285944\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /\.support-float-label\s*\{[^}]*background:\s*transparent\s*!important;[^}]*color:\s*#16803d\s*!important;/i);
  assert.match(styles, /\.support-float-icon \.whatsapp-logo\s*\{[^}]*color:\s*#25D366\s*!important;[^}]*fill:\s*#25D366\s*!important;/i);
});
