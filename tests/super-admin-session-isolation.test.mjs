import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("native authentication entry points revoke any existing Super Admin session before issuing a normal session", () => {
  const files = [
    ["../src/app/api/auth/signin/route.ts", "await createSession(user._id);"],
    ["../src/app/api/auth/verify-email/route.ts", "await createSession(user._id);"],
    ["../src/app/api/advertiser/activate/route.ts", "await createSession(userResult.insertedId);"],
  ];

  for (const [path, issueSession] of files) {
    const code = source(path);
    assert.match(code, /import \{ destroySuperAdminSession \} from "@\/lib\/super-admin-auth";/, path);
    const revoke = code.indexOf("await destroySuperAdminSession();");
    const issue = code.indexOf(issueSession);
    assert.ok(revoke >= 0, `${path} must revoke the privileged session`);
    assert.ok(issue > revoke, `${path} must revoke before issuing the standard session`);
  }
});

test("disabled Google OAuth callback cannot issue a session", () => {
  const code = source("../src/app/api/auth/google/callback/route.ts");
  assert.match(code, /external-auth-disabled/);
  assert.match(code, /status: 303/);
  assert.doesNotMatch(code, /createSession|destroySuperAdminSession|verifyGoogleIdToken/);
});

test("Super Admin session issuance revokes standard account session only after successful MFA verification", () => {
  const code = source("../src/app/api/super-admin/auth/signin/route.ts");
  assert.match(code, /import \{ cleanEmail, destroySession, verifyPassword \} from "@\/lib\/auth";/);
  const verifiedGuard = code.indexOf("if (!verified)");
  const revoke = code.indexOf("await destroySession();");
  const issue = code.indexOf('await createSuperAdminSession("primary");');
  assert.ok(verifiedGuard >= 0);
  assert.ok(revoke > verifiedGuard, "standard session must not be revoked before MFA is accepted");
  assert.ok(issue > revoke, "standard session must be revoked before Super Admin session issuance");
});

test("workspace UI never infers Super Admin access from the current URL or on session lookup failure", () => {
  const routeUi = source("../src/components/RouteAwareWorkspaceUi.tsx");
  const menu = source("../src/components/GlobalWorkspaceMenu.tsx");
  assert.match(routeUi, /privilegedData\?\.authenticated === true/);
  assert.doesNotMatch(routeUi, /if \(pathname\.startsWith\("\/super-admin"\)\)\s*\{\s*setAccessMode\("super-admin"\)/);
  assert.match(routeUi, /Fail closed: network errors never grant privileged visual access/);
  assert.doesNotMatch(menu, /accessMode === "super-admin" \|\| pathname\.startsWith\("\/super-admin"\)/);
  assert.doesNotMatch(menu, /accessMode === "staff" \|\| pathname\.startsWith\("\/admin"\)/);
});


test("legacy conflicting sessions revoke Super Admin access and privileged users do not fall back to the storefront", () => {
  const privilegedAuth = source("../src/lib/super-admin-auth.ts");
  const homepage = source("../src/app/page.tsx");
  assert.match(privilegedAuth, /if \(await getCurrentUser\(\)\) \{[\s\S]*?await destroySuperAdminSession\(\);[\s\S]*?return null;/);
  assert.match(homepage, /if \(await getCurrentSuperAdmin\(\)\) redirect\("\/super-admin"\);/);
});


test("first-time Super Admin MFA enrollment revokes the standard session before issuing the privileged session", () => {
  const code = source("../src/app/api/super-admin/auth/mfa/setup/route.ts");
  assert.ok(code.includes('import { destroySession } from "@/lib/auth";'));
  const successfulEnrollment = code.indexOf("if (!enabled)");
  const revoke = code.indexOf("await destroySession();");
  const clearSetup = code.indexOf("await destroySuperAdminMfaSetupSession();", revoke);
  const issue = code.indexOf('await createSuperAdminSession("primary");');
  assert.ok(successfulEnrollment >= 0);
  assert.ok(revoke > successfulEnrollment, "standard session is retained until enrollment succeeds");
  assert.ok(clearSetup > revoke, "setup session is cleared after standard session revocation");
  assert.ok(issue > clearSetup, "privileged session is issued only after both prior session steps");
});
