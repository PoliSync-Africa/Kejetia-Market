import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage announcement banner uses Kejetia orange with white foreground text", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /html body \.market-announcement-carousel,[\s\S]*?\.market-announcement-carousel \.market-announcement-slide a\s*\{[^}]*background-color:\s*#f97316\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /html body \.market-announcement-carousel \.market-announcement-slide a:hover\s*\{[^}]*color:\s*#ffffff\s*!important;/i);
});

test("floating WhatsApp support label stays hidden until requested and remains contrast-safe", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /html body a\.support-float \.support-float-label\s*\{[^}]*background:\s*#103d30\s*!important;[^}]*color:\s*#ffffff\s*!important;[^}]*opacity:\s*0\s*!important;[^}]*visibility:\s*hidden\s*!important;/i);
});
