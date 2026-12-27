import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const dashboard = await readFile(new URL("../src/app/super-admin/page.tsx", import.meta.url), "utf8");

test("Business Account advertising review is exposed as an available Super Admin panel", () => {
  assert.match(dashboard, /title: "Business Account advertising review"[\s\S]*?href: "\/admin\/advertising"[\s\S]*?status: "Campaign approval"/);
  assert.match(dashboard, /const available = \[[\s\S]*?"Campaign approval"[\s\S]*?\]\.includes\(panel\.status\)/);
  assert.match(dashboard, /available \? <Link href=\{panel\.href\} className="admin-dashboard-panel-link">Open panel/);
});
