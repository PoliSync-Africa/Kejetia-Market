import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const routePaths = [
  "src/app/api/orders/[id]/cancel/route.ts",
  "src/app/api/super-admin/staff/route.ts",
  "src/app/api/super-admin/seller-applications/route.ts",
  "src/app/api/super-admin/reconciliation/route.ts",
  "src/app/api/super-admin/reconciliation/decision/route.ts",
  "src/app/api/admin/advertising/route.ts",
  "src/app/api/admin/advertising/invite/route.ts",
  "src/app/api/orders/route.ts",
  "src/app/api/notifications/route.ts",
  "src/app/api/orders/[id]/confirm-delivery/route.ts",
  "src/app/api/orders/[id]/tracking/route.ts",
  "src/app/api/seller/payout-account/route.ts",
  "src/app/api/account/delivery-address/route.ts",
  "src/app/api/payments/paystack/initialize/route.ts",
  "src/app/api/payments/paystack/webhook/route.ts",
  "src/app/api/payments/paystack/verify/route.ts",
  "src/app/api/cron/expire-unpaid-orders/route.ts",
  "src/app/api/advertising/payments/verify/route.ts",
  "src/app/api/orders/[id]/reconciliation/route.ts",
  "src/app/api/advertising/payments/initialize/route.ts"
];

test("MongoDB helper selects the protected MFA staging database", async () => {
  const source = await readFile(new URL("../src/lib/mongodb.ts", import.meta.url), "utf8");
  assert.match(source, /const usesMfaStagingDatabase = isDedicatedMfaStagingService \|\| Boolean\(mfaStagingUri\);/);
  assert.match(source, /const isDedicatedMfaStagingService = process\.env\.RENDER === "true" && process\.env\.RENDER_SERVICE_ID === "srv-dbkgdpt9el5s73ei5olg";/);
  assert.match(source, /const uri = isDedicatedMfaStagingService \? \(mfaStagingUri \|\| undefined\) : mfaStagingUri \|\| process\.env\.MONGODB_URI;/, "the dedicated staging service must never fall back to the generic production URI");
  assert.match(source, /if \(isDedicatedMfaStagingService && !mfaStagingUri\)/, "the deployed staging service must fail closed if its staging URI is missing");
  assert.match(source, /parsed\.hostname\.toLowerCase\(\) !== "mfastaging\.yxcqvh9\.mongodb\.net"/, "the staging URI must use the dedicated Atlas cluster host");
  assert.match(source, /const dbName = usesMfaStagingDatabase \? "kejetia_mfa_staging" : process\.env\.MONGODB_DB \|\| "kejetia_market";/);
  assert.match(source, /if \(mfaStagingUri\) assertMfaStagingUri\(mfaStagingUri\);/);
  assert.match(source, /export async function getDatabase\(\): Promise<Db> \{\s*return \(await getMongoClient\(\)\)\.db\(dbName\);\s*\}/);
});

for (const path of routePaths) {
  test(path + " resolves the database through getDatabase()", async () => {
    const source = await readFile(new URL("../" + path, import.meta.url), "utf8");
    assert.doesNotMatch(
      source,
      /\bclient\.db\s*\(|\(await\s+getMongoClient\s*\(\s*\)\s*\)\.db\s*\(/,
      "route must not override the protected database name",
    );
    assert.match(
      source,
      /import\s*\{[^}]*\bgetDatabase\b[^}]*\}\s*from\s*"@\/lib\/mongodb";/,
      "route must import the shared database selector",
    );
    assert.match(source, /\bawait\s+getDatabase\s*\(\s*\)/);
    if (/\.startSession\s*\(/.test(source)) {
      assert.match(source, /getMongoClient/, "transaction route keeps the shared Mongo client for sessions");
    }
  });
}
