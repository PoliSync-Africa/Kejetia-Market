import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const routePaths = [
  "src/app/api/orders/[id]/cancel/route.ts",
  "src/app/api/admin/settings/route.ts",
  "src/app/api/admin/products/route.ts",
  "src/app/api/super-admin/staff/route.ts",
  "src/app/api/admin/advertising/route.ts",
  "src/app/api/orders/route.ts",
  "src/app/api/admin/advertising/invite/route.ts",
  "src/app/api/orders/[id]/dispute/route.ts",
  "src/app/api/super-admin/disputes/route.ts",
  "src/app/api/orders/[id]/tracking/route.ts",
  "src/app/api/seller/payout-account/route.ts",
  "src/app/api/cron/purge-scheduled-account-deletions/route.ts",
  "src/app/api/cron/auto-confirm-delivery/route.ts",
  "src/app/api/payments/paystack/webhook/route.ts",
  "src/app/api/super-admin/reconciliation/decision/route.ts",
  "src/app/api/orders/[id]/confirm-delivery/route.ts",
  "src/app/api/super-admin/seller-applications/route.ts",
  "src/app/api/notifications/route.ts",
  "src/app/api/cron/retry-order-emails/route.ts",
  "src/app/api/account/delivery-address/route.ts",
  "src/app/api/super-admin/reconciliation/route.ts",
  "src/app/api/payments/paystack/verify/route.ts",
  "src/app/api/cron/expire-unpaid-orders/route.ts",
  "src/app/api/advertising/payments/verify/route.ts",
  "src/app/api/orders/[id]/reconciliation/route.ts",
  "src/app/api/advertising/payments/initialize/route.ts",
  "src/app/api/payments/paystack/initialize/route.ts"
];

test("MongoDB helper forces the dedicated MFA staging database name", async () => {
  const source = await readFile(new URL("../src/lib/mongodb.ts", import.meta.url), "utf8");

  assert.match(
    source,
    /const dbName = usesMfaStagingDatabase \? "kejetia_mfa_staging" : process\.env\.MONGODB_DB \|\| "KejetiaMarket";/,
    "staging mode must override MONGODB_DB with the dedicated staging database",
  );
  assert.match(
    source,
    /parsed\.pathname\.replace\(\/\^\\\\\/\+\/, ""\)/,
    "staging URI pathname must strip leading forward slashes without an invalid regex literal",
  );
  assert.match(
    source,
    /const isExplicitNonProductionRenderBranch =/,
    "Render preview branches must be identified explicitly rather than rejected only because NODE_ENV is production",
  );
  assert.match(
    source,
    /renderGitBranch !== "main"/,
    "only an explicitly identified non-main Render branch may use isolated staging",
  );
  assert.match(
    source,
    /NODE_ENV === "production" && !isExplicitNonProductionRenderBranch/,
    "unknown production runtimes must fail closed",
  );
  assert.match(
    source,
    /if \(mfaStagingModeEnabled && isProductionDeployment\)/,
    "staging database mode must be forbidden in live/unknown production deployments",
  );
  assert.match(
    source,
    /export async function getDatabase\(\): Promise<Db> \{\s*return \(await getMongoClient\(\)\)\.db\(dbName\);\s*\}/,
    "the shared helper must use the environment-aware database name",
  );
});

for (const path of routePaths) {
  test(path + " uses environment-aware MongoDB selection", async () => {
    const source = await readFile(new URL("../" + path, import.meta.url), "utf8");

    assert.doesNotMatch(
      source,
      /\bclient\.db\s*\(|getMongoClient\s*\(\s*\)\s*\)\s*\.db\s*\(/,
      "route must not choose a database name directly from the environment",
    );
    assert.match(
      source,
      /import\s*\{[^}]*\bgetDatabase\b[^}]*\}\s*from\s*"@\/lib\/mongodb";/,
      "route must import the shared database-selection helper",
    );
    assert.match(
      source,
      /\bawait getDatabase\s*\(\s*\)/,
      "route must resolve the database using the shared helper",
    );

    if (/\.startSession\s*\(/.test(source)) {
      assert.match(source, /getMongoClient/, "transaction route keeps access to the shared MongoDB client");
      assert.match(source, /await getDatabase\s*\(\s*\)/, "transaction operations use the selected database");
    }
  });
}


test("misconfigured non-main Render branches fail closed instead of falling back to the marketplace database", async () => {
  const source = await readFile(new URL("../src/lib/mongodb.ts", import.meta.url), "utf8");
  assert.match(source, /const isUnidentifiedRenderBranch = Boolean\(renderServiceId\) && !renderGitBranch;/);
  assert.match(source, /if \(isUnidentifiedRenderBranch && process\.env\.NODE_ENV === "production"\)/);
  assert.match(source, /if \(isExplicitNonProductionRenderBranch\) \{/);
  assert.match(source, /if \(!mfaStagingModeEnabled\)/);
  assert.match(source, /if \(!mfaStagingUri\)/);
  assert.match(source, /Refusing to fall back to MONGODB_URI/);
  assert.match(source, /const usesMfaStagingDatabase = mfaStagingModeEnabled;/);
});
