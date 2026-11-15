import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage announcement banner uses a dark background with white foreground text", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /html body \.market-announcement-carousel,[\s\S]*?\.market-announcement-carousel \.market-announcement-slide a\s*\{[^}]*background-color:\s*#171717\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /html body \.market-announcement-carousel \.market-announcement-slide a:hover\s*\{[^}]*color:\s*#d7ef8c\s*!important;/i);
});

test("floating WhatsApp support label has a dedicated contrast-safe background", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /html body a\\.support-float \.support-float-label\\s*\\{[\\s\\S]*?background:\\s*#103d30\\s*!important;[\\s\\S]*?color:\\s*#ffffff\\s*!important;[\\s\\S]*?opacity:\\s*0\\s*!important;[\\s\\S]*?visibility:\\s*hidden\\s*!important;/i);
});
