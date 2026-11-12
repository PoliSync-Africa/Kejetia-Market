import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("staff mutations require recent MFA and a documented reason", async () => {
  const route = await readFile(new URL("../src/app/api/super-admin/staff/route.ts", import.meta.url), "utf8");
  assert.match(route, /requireSuperAdmin\(true\)/, "staff management must require recent MFA");
  assert.match(route, /reason\.length < 10/, "mutations must require a meaningful reason");
  assert.match(route, /actorType: "super_admin"/);
  assert.match(route, /targetType: "staff_user"/);
  assert.match(route, /previousState/);
  assert.match(route, /nextState/);
  assert.match(route, /\{ session \}/, "staff writes and audit records must share a transaction");
  assert.match(route, /await session\.endSession\(\)/, "transaction session must be cleaned up");
});

test("staff creation audit records actor, target, reason, and initial permissions", async () => {
  const route = await readFile(new URL("../src/app/api/super-admin/staff/route.ts", import.meta.url), "utf8");
  assert.match(route, /action: "staff_created"[\s\S]*?targetType: "staff_user"[\s\S]*?targetId: result\.insertedId[\s\S]*?permissions, reason/);
  assert.match(route, /previousState: null/);
  assert.match(route, /nextState: \{ role: "staff", permissions, suspended: false \}/);
});

test("staff updates audit before-and-after role, permissions, and suspension state", async () => {
  const route = await readFile(new URL("../src/app/api/super-admin/staff/route.ts", import.meta.url), "utf8");
  assert.match(route, /const previousState = \{[\s\S]*?role: target\.role[\s\S]*?permissions:[\s\S]*?suspended: Boolean\(target\.disabledAt\)/);
  assert.match(route, /const nextState = \{[\s\S]*?role: action === "reassign_legacy_admin" \? "staff" : target\.role[\s\S]*?permissions: permissions \?\? previousState\.permissions[\s\S]*?suspended:/);
  assert.match(route, /actorId: actor\._id, actorType: "super_admin", action: auditAction,[\s\S]*?targetType: "staff_user", targetId, reason,[\s\S]*?previousState, nextState/);
});
