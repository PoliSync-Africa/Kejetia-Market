import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const helper = await readFile(new URL("../src/lib/super-admin-soundbox.ts", import.meta.url), "utf8");
const route = await readFile(new URL("../src/app/api/super-admin/soundbox/route.ts", import.meta.url), "utf8");
const client = await readFile(new URL("../src/app/super-admin/soundbox/SuperAdminSoundboxClient.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../src/app/super-admin/page.tsx", import.meta.url), "utf8");

test("soundbox is restricted to explicitly configured non-main Render staging", () => {
  assert.match(helper, /RENDER_SERVICE_ID/);
  assert.match(helper, /RENDER_GIT_BRANCH/);
  assert.match(helper, /RENDER_GIT_BRANCH !== "main"/);
  assert.match(helper, /SUPER_ADMIN_MFA_STAGING_MODE === "true"/);
  assert.match(route, /isSoundboxStagingEnvironment\(\)/);
});

test("both API methods require recent Super Admin MFA", () => {
  assert.equal((route.match(/getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/g) || []).length, 2);
});

test("diagnostic payloads have bounded route, duration, viewport and details", () => {
  assert.match(helper, /x\.route\.length > 180/);
  assert.match(helper, /x\.durationMs > 120000/);
  assert.match(helper, /v\.width > 10000/);
  assert.match(helper, /x\.details\.length > 8/);
});

test("diagnostic API does not invoke payment or order mutation providers", () => {
  assert.doesNotMatch(route, /paystack|flutterwave|refund|payout|createOrder/i);
  assert.match(route, /No platform transaction was attempted/);
});

test("dashboard links the soundbox and the UI explains the measurement limitations", () => {
  assert.match(dashboard, /Platform Experience & Soundbox/);
  assert.match(client, /does not yet run end-to-end buyer, seller, advertising, checkout/);
  assert.match(client, /Test sound/);
});
