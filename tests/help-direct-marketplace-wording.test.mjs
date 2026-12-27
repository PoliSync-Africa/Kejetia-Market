import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const help = readFileSync(new URL("../src/app/help/page.tsx", import.meta.url), "utf8");

test("Help Centre safety guidance permits ordinary direct buyer-vendor transactions", () => {
  assert.match(help, /Direct buyer-vendor contact and payment are permitted for ordinary marketplace listings/i);
  assert.match(help, /Do not use direct transactions to evade safety rules, misrepresent payment, or facilitate fraud/i);
  assert.doesNotMatch(help, /Do not move a transaction off-platform to avoid safety or payment controls/i);
});
