import test from "node:test";
import assert from "node:assert/strict";
import {
  canUseAdvertiserSelfService,
  canStartSellerOnboarding,
  canAccessSellerOnboarding,
  canReviewAdvertising,
  canManageStaff
} from "../src/lib/role-permissions.mjs";

test("advertiser self-service is limited to buyer and eligible seller accounts", () => {
  assert.equal(canUseAdvertiserSelfService("buyer"), true);
  assert.equal(canUseAdvertiserSelfService("seller", "pending"), true);
  assert.equal(canUseAdvertiserSelfService("seller", "approved"), true);
  assert.equal(canUseAdvertiserSelfService("seller", "suspended"), false);
  assert.equal(canUseAdvertiserSelfService("staff"), false);
  assert.equal(canUseAdvertiserSelfService("super_admin"), false);
  assert.equal(canUseAdvertiserSelfService("legacy_admin"), false);
});

test("seller onboarding is limited to buyers and sellers who may apply", () => {
  assert.equal(canStartSellerOnboarding("buyer"), true);
  assert.equal(canStartSellerOnboarding("seller", "pending"), true);
  assert.equal(canStartSellerOnboarding("seller", "approved"), false);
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
