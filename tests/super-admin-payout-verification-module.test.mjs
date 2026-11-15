import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const page = read("../src/app/super-admin/payout-verification/page.tsx");
const panel = read("../src/app/super-admin/payout-verification/PayoutVerificationPanel.tsx");

test("Super Admin payout verification page does not import a missing component", () => {
  assert.match(page, /await import\("\.\/PayoutVerificationPanel"\)/);
  assert.doesNotMatch(page, /from "\.\/PayoutVerificationPanel"/);
  assert.match(page, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
});

test("the payout verification panel exists in the expected app directory", () => {
  assert.match(panel, /export default function PayoutVerificationPanel\(\)/);
  assert.match(panel, /\/api\/super-admin\/payout-verification/);
});
