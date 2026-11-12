import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/pricing/route.ts", import.meta.url), "utf8");

test("marketplace pricing changes and their audit records commit atomically", () => {
  assert.ok(route.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'), "pricing updates require recent Super Admin MFA");
  assert.ok(route.includes("const session = client.startSession()"), "pricing update creates a MongoDB session");
  assert.ok(route.includes("await session.withTransaction(async () => {"), "pricing update uses a transaction");
  assert.match(route, /collection\("pricing_configs"\)\.updateOne\([\s\S]*?\{ upsert: true, session \}/, "pricing configuration update must use the transaction session");
  assert.match(route, /collection\("admin_audit_log"\)\.insertOne\([\s\S]*?\}, \{ session \}\)/, "audit record must use the same transaction session");
  assert.ok(route.includes('targetType: "pricing_config"'), "audit entry identifies the affected configuration");
  assert.ok(route.includes('targetId: "marketplace-default"'), "audit entry identifies the affected pricing record");
  assert.ok(route.includes("await session.endSession()"), "MongoDB session is always released");
});
