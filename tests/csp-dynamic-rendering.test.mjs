import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const rootLayout = read("../src/app/layout.tsx");
const postbuildGuard = read("../scripts/assert-csp-dynamic-rendering.mjs");

const interactiveRoutes = [
  ["/", "../src/app/page.tsx"],
  ["/account", "../src/app/account/page.tsx"],
  ["/seller/onboarding", "../src/app/seller/onboarding/page.tsx"],
  ["/advertiser/signup", "../src/app/advertiser/signup/page.tsx"],
  ["/super-admin/login", "../src/app/super-admin/login/page.tsx"],
  ["/verify-email", "../src/app/verify-email/page.tsx"],
  ["/forgot-password", "../src/app/forgot-password/page.tsx"],
  ["/reset-password", "../src/app/reset-password/page.tsx"],
  ["/settings/security", "../src/app/settings/security/page.tsx"],
  ["/settings/mfa", "../src/app/settings/mfa/page.tsx"],
  ["/account/mfa", "../src/app/account/mfa/page.tsx"]
];

test("shared server layout enables request-time nonce rendering for all interactive user flows", () => {
  assert.match(rootLayout, /export const dynamic = "force-dynamic"/);
  for (const [route, path] of interactiveRoutes) {
    const source = read(path);
    assert.ok(source.length > 0, `missing source for ${route}`);
  }
});

test("build guard covers account, seller, advertiser, Super Admin, and recovery routes", () => {
  for (const [route] of interactiveRoutes) {
    assert.ok(postbuildGuard.includes(`"${route}"`), `postbuild guard is missing ${route}`);
  }
  assert.match(postbuildGuard, /prerender-manifest\.json/);
  assert.match(postbuildGuard, /Object\.hasOwn/);
});
