import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("guest session lookup returns a normal session-state response, not an HTTP error", async () => {
  const route = await readFile(new URL("../src/app/api/auth/me/route.ts", import.meta.url), "utf8");
  assert.match(route, /if \(!user\) return NextResponse\.json\(\{ authenticated: false \}, \{ headers: \{ "Cache-Control": "no-store" \} \}\);/);
  assert.doesNotMatch(route, /authenticated: false \}, \{ status: 401/);
});

test("account settings do not treat an unauthenticated 200 response as a signed-in user", async () => {
  const settings = await readFile(new URL("../src/app/settings/page.tsx", import.meta.url), "utf8");
  assert.match(settings, /data\?\.authenticated !== true \|\| !data\.user\) return null/);
});

test("advertiser portal requires an authenticated user in the session payload", async () => {
  const advertise = await readFile(new URL("../src/app/advertise/AdvertiseClient.tsx", import.meta.url), "utf8");
  assert.match(advertise, /mePayload\?\.authenticated !== true \|\| !mePayload\.user/);
});

test("guest display preferences remain available when no account is signed in", async () => {
  const preferences = await readFile(new URL("../src/app/settings/display-accessibility/page.tsx", import.meta.url), "utf8");
  assert.match(preferences, /data\?\.authenticated !== true \|\| !data\.user/);
  assert.match(preferences, /applyLocalPreferences\(\)/);
});

test("privileged guest session lookup reveals only signed-out state without an error status", async () => {
  const route = await readFile(new URL("../src/app/api/super-admin/auth/me/route.ts", import.meta.url), "utf8");
  assert.match(route, /if \(!superAdmin\) \{\s*return NextResponse\.json\(\{ authenticated: false \}, \{ headers:/);
  assert.doesNotMatch(route, /status: 401/);
  const admin = await readFile(new URL("../src/app/admin/page.tsx", import.meta.url), "utf8");
  assert.match(admin, /privilegedData\.authenticated === true/);
});
