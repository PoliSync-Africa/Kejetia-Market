import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("announcement carousel text and links use high-contrast colors on Kejetia orange background", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const slideStart = styles.indexOf(".market-announcement-slide {");
  const slideEnd = styles.indexOf(".market-announcement-slide a {", slideStart);
  assert.notEqual(slideStart, -1);
  assert.notEqual(slideEnd, -1);
  const slide = styles.slice(slideStart, slideEnd);
  assert.match(slide, /color:\s*#ffffff/i);
  assert.doesNotMatch(slide, /color:\s*#ff1a1a/i);
  const linkStart = slideEnd;
  const linkEnd = styles.indexOf(".announcement-slide-one", linkStart);
  const link = styles.slice(linkStart, linkEnd);
  assert.match(link, /color:\s*#ffffff/i);
  assert.match(link, /text-decoration:\s*underline/);
});
