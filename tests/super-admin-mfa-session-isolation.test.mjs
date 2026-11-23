import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const setupRoute = read("../src/app/api/super-admin/auth/mfa/setup/route.ts");
const signInRoute = read("../src/app/api/super-admin/auth/signin/route.ts");

test("first-time MFA setup revokes the standard session only after enrollment commits", () => {
  assert.match(setupRoute, /import \{ destroySession \} from "@\/lib\/auth";/);
  const successGuard = setupRoute.indexOf("if (!enabled)");
  const revokeStandardSession = setupRoute.indexOf("await destroySession();");
  const revokeSetupSession = setupRoute.indexOf("await destroySuperAdminMfaSetupSession();", revokeStandardSession + 1);
  const createPrivilegedSession = setupRoute.indexOf('await createSuperAdminSession("primary");');

  assert.ok(successGuard >= 0, "MFA transaction failure guard must exist");
  assert.ok(revokeStandardSession > successGuard, "do not revoke a standard session if MFA enrollment failed");
  assert.ok(revokeSetupSession > revokeStandardSession, "clear the one-time MFA setup session after revoking standard auth");
  assert.ok(createPrivilegedSession > revokeSetupSession, "only issue the privileged session after cleaning up existing session cookies");
});

test("standard session revocation occurs only after verified MFA on direct Super Admin sign-in", () => {
  const verifiedGuard = signInRoute.indexOf("if (!verified)");
  const revokeStandardSession = signInRoute.indexOf("await destroySession();");
  const createPrivilegedSession = signInRoute.indexOf('await createSuperAdminSession("primary");');

  assert.ok(verifiedGuard >= 0);
  assert.ok(revokeStandardSession > verifiedGuard);
  assert.ok(createPrivilegedSession > revokeStandardSession);
});
