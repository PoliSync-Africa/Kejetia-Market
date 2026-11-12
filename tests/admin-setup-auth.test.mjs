import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("admin setup endpoint requires a recent Super Admin MFA session", async () => {
  const source = await readFile(
    new URL("../src/app/api/admin/setup/route.ts", import.meta.url),
    "utf8",
  );

  assert.match(source, /getCurrentSuperAdmin\(\{\s*requireRecentMfa:\s*true\s*\}\)/);
  assert.match(source, /status:\s*403/);
  assert.match(source, /Cache-Control.*no-store/);
  assert.match(source, /ensureMarketplaceIndexes\(db\)/);
  assert.match(source, /ensureProductIndexes\(db\)/);
  assert.doesNotMatch(source, /MARKETPLACE_SETUP_KEY/);
  assert.doesNotMatch(source, /x-marketplace-setup-key/);
});
