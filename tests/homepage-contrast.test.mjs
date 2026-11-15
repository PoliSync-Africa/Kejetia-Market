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
  const globalStyles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /\.button-light\s*\{[^}]*background:\s*#285944\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float\s*\{[\s\S]*?position:\s*fixed\s*!important;[\s\S]*?flex-direction:\s*column\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-label\s*\{[\s\S]*?background:\s*linear-gradient\([\s\S]*?color:\s*#ffffff\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-label\s*\{[\s\S]*?color:\s*#ffffff\s*!important;[\s\S]*?font-size:\s*13px\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-icon \.whatsapp-logo\s*\{[\s\S]*?color:\s*#ffffff\s*!important;[\s\S]*?fill:\s*#ffffff\s*!important;/i);
});
