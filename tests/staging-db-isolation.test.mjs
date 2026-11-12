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
    /const dbName = usesMfaStagingDatabase \? "kejetia_mfa_staging" : process\.env\.MONGODB_DB \|\| "kejetia_market";/,
    "staging mode must override MONGODB_DB with the dedicated staging database",
  );
  assert.match(
    source,
    /const isExplicitNonProductionRenderBranch =/,
    "Render preview branches must be identified explicitly rather than rejected only because NODE_ENV is production",
  );
  assert.match(
    source,
    /RENDER_GIT_BRANCH !== "main"/,
    "only an explicitly identified non-main Render branch may use isolated staging",
  );
  assert.match(
    source,
    /NODE_ENV === "production" && !isExplicitNonProductionRenderBranch/,
    "unknown production runtimes must fail closed",
  );
  assert.match(
    source,
    /if \(usesMfaStagingDatabase && isProductionDeployment\)/,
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


import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const stagingUri = "mongodb+srv://test:test@cluster.example.invalid/kejetia_mfa_staging";
const productionUri = "mongodb+srv://test:test@cluster.example.invalid/kejetia_market";

function importMongoHelper(overrides) {
  const result = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      "--input-type=module",
      "-e",
      "import('./src/lib/mongodb.ts').then(() => process.exit(0)).catch((error) => { console.error(error.message); process.exit(42); })",
    ],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        RENDER_SERVICE_ID: "srv-preview-test",
        RENDER_GIT_BRANCH: "feature/test-isolation",
        MONGODB_URI: productionUri,
        SUPER_ADMIN_MFA_STAGING_MODE: "true",
        MFA_STAGING_MONGODB_URI: stagingUri,
        ...overrides,
      },
    },
  );
  return { ...result, output: (result.stderr || "") + (result.stdout || "") };
}

test("preview refuses to fall back to MONGODB_URI when staging URI is missing", () => {
  const result = importMongoHelper({ MFA_STAGING_MONGODB_URI: "" });
  assert.equal(result.status, 42, result.output);
  assert.match(result.output, /must configure MFA_STAGING_MONGODB_URI/);
  assert.doesNotMatch(result.output, /cluster\.example\.invalid/);
});

test("preview refuses to use MONGODB_URI when staging mode is disabled", () => {
  const result = importMongoHelper({ SUPER_ADMIN_MFA_STAGING_MODE: "false" });
  assert.equal(result.status, 42, result.output);
  assert.match(result.output, /must set SUPER_ADMIN_MFA_STAGING_MODE=true/);
});

test("preview refuses a staging URI targeting the wrong database", () => {
  const result = importMongoHelper({
    MFA_STAGING_MONGODB_URI: "mongodb+srv://test:test@cluster.example.invalid/kejetia_market",
  });
  assert.equal(result.status, 42, result.output);
  assert.match(result.output, /MFA_STAGING_MONGODB_URI must target kejetia_mfa_staging/);
});

test("preview accepts a dedicated staging URI and never connects during module import", () => {
  const result = importMongoHelper({});
  assert.equal(result.status, 0, result.output);
});

test("main production refuses staging mode even if a staging URI is present", () => {
  const result = importMongoHelper({
    RENDER_GIT_BRANCH: "main",
    SUPER_ADMIN_MFA_STAGING_MODE: "true",
  });
  assert.equal(result.status, 42, result.output);
  assert.match(result.output, /only allowed on an explicitly identified non-main Render branch/);
});

test("production-mode Render service with unknown branch fails closed", () => {
  const result = importMongoHelper({ RENDER_GIT_BRANCH: "" });
  assert.equal(result.status, 42, result.output);
  assert.match(result.output, /Cannot determine the Render branch/);
});


test("production-mode service with a non-main branch but missing Render service ID fails closed when staging is requested", () => {
  const result = importMongoHelper({
    RENDER_SERVICE_ID: "",
    RENDER_GIT_BRANCH: "feature/test-isolation",
    SUPER_ADMIN_MFA_STAGING_MODE: "true",
  });
  assert.equal(result.status, 42, result.output);
  assert.match(result.output, /only allowed on an explicitly identified non-main Render branch/);
});
