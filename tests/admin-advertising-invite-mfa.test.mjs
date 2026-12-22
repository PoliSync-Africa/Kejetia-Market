import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(
  new URL("../src/app/api/admin/advertising/invite/route.ts", import.meta.url),
  "utf8"
);

test("Super Admin business invitations require a recent MFA verification", () => {
  assert.match(
    route,
    /getCurrentSuperAdmin\(\{\s*requireRecentMfa:\s*true\s*\}\)/,
    "invitation creation must explicitly require recent Super Admin MFA"
  );
  assert.doesNotMatch(
    route,
    /getCurrentSuperAdmin\(\s*\)/,
    "the invitation route must not use the default Super Admin session check"
  );
});

test("staff invitation access remains permission-gated when the actor is not Super Admin", () => {
  assert.match(route, /hasPermission\(admin, "advertising:review"\)/);
  assert.match(route, /if \(!superAdmin && \(!admin \|\| !hasPermission\(admin, "advertising:review"\)\)\)/);
});
