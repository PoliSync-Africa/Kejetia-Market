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
  const supportButton = await readFile(new URL("../src/components/SupportButton.tsx", import.meta.url), "utf8");
  assert.match(styles, /\.button-light\s*\{[^}]*background:\s*#285944\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float\s*\{[\s\S]*?position:\s*fixed\s*!important;[\s\S]*?flex-direction:\s*column\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-icon\s*\{[\s\S]*?width:\s*54px\s*!important;[\s\S]*?border:\s*2px solid #ffffff\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-label\s*\{[^}]*background:\s*#103d30\s*!important;[^}]*color:\s*#ffffff\s*!important;[^}]*opacity:\s*0\s*!important;[^}]*visibility:\s*hidden\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-label\s*\{[\s\S]*?font-size:\s*10px\s*!important;[\s\S]*?font-weight:\s*400\s*!important;/i);
  assert.match(globalStyles, /html body a\.support-float \.support-float-icon \.whatsapp-logo\s*\{[\s\S]*?color:\s*#ffffff\s*!important;[\s\S]*?fill:\s*#ffffff\s*!important;/i);
  assert.match(globalStyles, /--support-left,\s*auto/);
  assert.match(globalStyles, /--support-top,\s*auto/);
  assert.match(globalStyles, /touch-action:\s*none/);
  assert.match(supportButton, /onPointerDown=\{handlePointerDown\}/);
  assert.match(supportButton, /onPointerMove=\{handlePointerMove\}/);
  assert.match(supportButton, /onPointerUp=\{finishDrag\}/);
  assert.match(supportButton, /localStorage\.setItem\(POSITION_KEY/);
  assert.match(supportButton, /setPointerCapture\(event\.pointerId\)/);
});

test("floating WhatsApp support can be dragged and remembers its position", async () => {
  const component = await readFile(new URL("../src/components/SupportButton.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(component, /onPointerDown=\{handlePointerDown\}/);
  assert.match(component, /onPointerMove=\{handlePointerMove\}/);
  assert.match(component, /localStorage\.setItem\(POSITION_KEY/);
  assert.match(component, /event\.preventDefault\(\)/);
  assert.match(styles, /html body a\.support-float\s*\{[\s\S]*?touch-action:\s*none;/i);
  assert.match(styles, /html body a\.support-float \.support-float-label\s*\{[\s\S]*?opacity:\s*0\s*!important;[\s\S]*?visibility:\s*hidden\s*!important;/i);
});
