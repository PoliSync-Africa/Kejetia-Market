import test from "node:test";
import assert from "node:assert/strict";
import { isSellerStoreNameMigrationAuthorized } from "../src/lib/seller-store-name-migration-trigger.ts";
import { readFileSync } from "node:fs";

const token = "seller-store-name-migration-test-token-0123456789abcdef";

test("migration trigger rejects missing, weak, and malformed bearer credentials", () => {
  assert.equal(isSellerStoreNameMigrationAuthorized(null, token), false);
  assert.equal(isSellerStoreNameMigrationAuthorized("Basic abc", token), false);
  assert.equal(isSellerStoreNameMigrationAuthorized("Bearer wrong-token", token), false);
  assert.equal(isSellerStoreNameMigrationAuthorized("Bearer " + token, "short"), false);
  assert.equal(isSellerStoreNameMigrationAuthorized("Bearer " + token, undefined), false);
});

test("migration trigger accepts only the exact configured bearer token", () => {
  assert.equal(isSellerStoreNameMigrationAuthorized("Bearer " + token, token), true);
  assert.equal(isSellerStoreNameMigrationAuthorized("Bearer " + token + "x", token), false);
});

test("production migration trigger is POST-only, opt-in, and pinned to KejetiaMarket", () => {
  const source = readFileSync(new URL("../src/app/api/internal/migrations/seller-store-name/route.ts", import.meta.url), "utf8");
  assert.match(source, /export async function POST\(request: Request\)/);
  assert.doesNotMatch(source, /export async function GET/);
  assert.match(source, /SELLER_STORE_NAME_MIGRATION_TRIGGER_ENABLED !== "true"/);
  assert.match(source, /CRON_SECRET/);
  assert.match(source, /"--target",\s*"production"/);
  assert.match(source, /"--confirm-database",\s*"KejetiaMarket"/);
  assert.match(source, /"--allow-production"/);
  assert.match(source, /configuredDatabase !== "KejetiaMarket"/);
  assert.match(source, /MONGODB_DB: configuredDatabase/);
  assert.match(source, /Cache-Control": "no-store"/);
});

test("migration script follows the app's configured database name", () => {
  const source = readFileSync(new URL("../scripts/migrate-seller-store-name-index.mjs", import.meta.url), "utf8");
  assert.match(source, /const configuredDatabase = process\.env\.MONGODB_DB\?\.trim\(\) \|\| "KejetiaMarket"/);
  assert.match(source, /const db = client\.db\(configuredDatabase\)/);
  assert.match(source, /if \(!hasExpectedIndex\(verifiedIndex\)\)/);
  assert.match(source, /const completedMarker = await migrations\.findOne/);
});
