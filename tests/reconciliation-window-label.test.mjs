import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const reconciliationPage = readFileSync(new URL("../src/app/admin/reconciliation/page.tsx", import.meta.url), "utf8");
const autoConfirmRoute = readFileSync(new URL("../src/app/api/cron/auto-confirm-delivery/route.ts", import.meta.url), "utf8");

test("Super Admin reconciliation displays the configured 24-hour confirmation fallback", () => {
  assert.match(autoConfirmRoute, /const FALLBACK_HOURS = 24/);
  assert.match(reconciliationPage, /24-hour confirmation window ended/);
  assert.doesNotMatch(reconciliationPage, /48-hour window ended/);
});
