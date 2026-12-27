import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canUseAdvertiserSelfService,
  canStartSellerOnboarding,
  canAccessSellerOnboarding,
  canReviewAdvertising,
  canManageStaff
} from "../src/lib/role-permissions.mjs";

test("all ordinary member accounts can use advertiser self-service unless suspended", () => {
  assert.equal(canUseAdvertiserSelfService("buyer"), true);
  assert.equal(canUseAdvertiserSelfService("seller", "pending"), true);
  assert.equal(canUseAdvertiserSelfService("seller", "approved"), true);
  assert.equal(canUseAdvertiserSelfService("seller", "suspended"), false);
  assert.equal(canUseAdvertiserSelfService("staff"), false);
  assert.equal(canUseAdvertiserSelfService("super_admin"), false);
  assert.equal(canUseAdvertiserSelfService("legacy_admin"), false);
});

test("optional shop setup is available to all ordinary member accounts", () => {
  assert.equal(canStartSellerOnboarding("buyer"), true);
  assert.equal(canStartSellerOnboarding("seller", "pending"), true);
  assert.equal(canStartSellerOnboarding("seller", "approved"), true);
  assert.equal(canStartSellerOnboarding("seller", "suspended"), false);
  assert.equal(canStartSellerOnboarding("staff"), false);
  assert.equal(canStartSellerOnboarding("super_admin"), false);
});

test("normal user roles cannot impersonate the separate Super Admin reviewer", () => {
  assert.equal(canReviewAdvertising("super_admin"), false);
  assert.equal(canManageStaff("super_admin"), false);
  assert.equal(canReviewAdvertising("staff", ["advertising:review"]), true);
  assert.equal(canReviewAdvertising("staff", []), false);
  assert.equal(canReviewAdvertising("staff", ["other:permission"]), false);
  assert.equal(canReviewAdvertising("buyer", ["advertising:review"]), false);
  assert.equal(canReviewAdvertising("seller", ["advertising:review"]), false);
});

test("normal user accounts cannot manage staff", () => {
  assert.equal(canManageStaff("super_admin"), false);
  for (const role of ["staff", "buyer", "seller", "legacy_admin"]) {
    assert.equal(canManageStaff(role), false, role);
  }
});

test("seller onboarding status and certificate routes exclude staff and Super Admin", () => {
  assert.equal(canAccessSellerOnboarding("buyer"), true);
  assert.equal(canAccessSellerOnboarding("seller"), true);
  assert.equal(canAccessSellerOnboarding("staff"), false);
  assert.equal(canAccessSellerOnboarding("super_admin"), false);
  assert.equal(canAccessSellerOnboarding("legacy_admin"), false);
});

import { ObjectId } from "mongodb";
import { sameObjectId } from "../src/lib/object-id-equality.mjs";

test("separate ObjectId instances with the same value match", () => {
  const id = new ObjectId("65a000000000000000000001");
  const persistedId = new ObjectId(id.toHexString());
  assert.notStrictEqual(id, persistedId);
  assert.equal(sameObjectId(id, persistedId), true);
});

test("different ObjectId values do not match", () => {
  const expectedId = new ObjectId("65a000000000000000000001");
  const persistedId = new ObjectId("65a000000000000000000002");
  assert.equal(sameObjectId(expectedId, persistedId), false);
});


test("Super Admin is a separate platform identity, never a normal user role", () => {
  const authSource = readFileSync(new URL("../src/lib/auth.ts", import.meta.url), "utf8");
  const signInSource = readFileSync(new URL("../src/app/api/auth/signin/route.ts", import.meta.url), "utf8");
  const signUpSource = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");

  assert.match(authSource, /export type UserRole = "buyer" \| "seller" \| "staff";/);
  assert.doesNotMatch(authSource, /UserRole = .*super_admin/);
  assert.match(signInSource, /hasOwnProperty\.call\(body, "requiredRole"\)/);
  assert.match(signInSource, /hasOwnProperty\.call\(body, "role"\)/);
  assert.match(signInSource, /\["buyer", "seller", "staff"\]\.includes\(user\.role\)/);
  assert.match(signInSource, /user\.role === "admin" \|\| user\.role === "super_admin"/);
  assert.match(signInSource, /account role has not been changed/);
  assert.match(authSource, /user\.role === "admin" \|\| user\.role === "super_admin"/);
  assert.match(authSource, /if \(!\["buyer", "seller", "staff"\]\.includes\(user\.role\)\) return null/);
  assert.match(signUpSource, /body\.accountType === "seller"/);
  assert.doesNotMatch(signUpSource, /role:\s*body\.role/);
});

test("workspace hamburger uses shared authenticated access state for privileged and staff sessions", () => {
  const menuSource = readFileSync(new URL("../src/components/GlobalWorkspaceMenu.tsx", import.meta.url), "utf8");
  const sessionHostSource = readFileSync(new URL("../src/components/RouteAwareWorkspaceUi.tsx", import.meta.url), "utf8");
  assert.match(sessionHostSource, /\/api\/super-admin\/auth\/me/);
  assert.match(sessionHostSource, /\/api\/auth\/me/);
  assert.match(menuSource, /accessMode: AccessMode; staffPermissions: string\[\]/);
  assert.doesNotMatch(menuSource, /fetch\(["']\/api\/auth\/me/);
  assert.match(menuSource, /SUPER ADMIN DASHBOARD/);
  assert.match(menuSource, /ADMIN DASHBOARD/);
  assert.match(menuSource, /staffPermissions\.includes\("advertising:review"\)/);
  assert.match(menuSource, /superAdminItems\.map/);
  assert.doesNotMatch(menuSource.slice(menuSource.indexOf('accessMode === "super-admin" ?'), menuSource.indexOf('accessMode === "staff" ?')), /href="\/privacy"|href="\/terms"|href="\/help"/);
});

test("legacy buyer and seller roles have identical member selling and advertising access", () => {
  for (const role of ["buyer", "seller"]) {
    assert.equal(canUseAdvertiserSelfService(role, "approved"), true, role);
    assert.equal(canAccessSellerOnboarding(role), true, role);
    assert.equal(canStartSellerOnboarding(role, "approved"), true, role);
  }
});
