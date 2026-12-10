import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("shared app shell includes a back-to-top control on every route", async () => {
  const layout = await read("../src/app/layout.tsx");
  const button = await read("../src/components/BackToTopButton.tsx");
  const css = await read("../src/app/back-to-top.css");

  assert.match(layout, /import BackToTopButton from "@\/components\/BackToTopButton"/);
  assert.match(layout, /<BackToTopButton \/>/);
  assert.match(button, /window\.scrollY > 400/);
  assert.match(button, /aria-label="Back to top"/);
  assert.match(button, /window\.scrollTo\(\{ top: 0/);
  assert.match(css, /position: fixed/);
});

test("shared brand logo routes visitors to the main homepage", async () => {
  const header = await read("../src/components/KejetiaBrandHeader.tsx");
  assert.match(header, /href="\/"/);
  assert.match(header, /aria-label="Kejetia Market Online Shopping Mall home"/);
});
