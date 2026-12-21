import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("homepage advertising link has descriptive text and hides its decorative icon", () => {
  assert.match(
    home,
    /<Link href="\/advertise">View all advertising options <ArrowRight size=\{13\} aria-hidden="true" \/><\/Link>/,
    "the advertising link should describe its destination and hide the decorative arrow from assistive technology",
  );
  assert.doesNotMatch(
    home,
    /<Link href="\/advertise">View all <ArrowRight/,
    "avoid ambiguous 'View all' link text",
  );
});
