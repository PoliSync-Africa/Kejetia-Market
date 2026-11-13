import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const middlewarePath = new URL("../src/middleware.ts", import.meta.url);
const rootMiddlewarePath = new URL("../middleware.ts", import.meta.url);

test("origin protection middleware is registered alongside the src app directory", () => {
  assert.equal(existsSync(middlewarePath), true, "src/middleware.ts must exist");
  assert.equal(
    existsSync(rootMiddlewarePath),
    false,
    "remove the duplicate root middleware so the configured src app structure is unambiguous",
  );
});

test("production origin protection fails closed when the origin verification header is missing or invalid", () => {
  const source = readFileSync(middlewarePath, "utf8");

  assert.match(source, /const ORIGIN_HEADER = ["']x-kejetia-origin-verify["']/);
  assert.match(source, /process\.env\.ORIGIN_VERIFY_SECRET/);
  assert.match(source, /status:\s*403/);
  assert.match(source, /status:\s*503/);
  assert.match(source, /matcher:\s*\[["']\/:path\*["']\]/);
  assert.match(source, /pathname === ["']\/api\/health["']/);
});


test("direct-origin bypass is restricted to the dedicated PR #371 staging service and branch", () => {
  const source = readFileSync(middlewarePath, "utf8");

  assert.match(source, /const STAGING_ORIGIN_BYPASS_SERVICE_ID = "srv-dbr3snojo6nc73elboo0";/);
  assert.match(source, /const STAGING_ORIGIN_BYPASS_BRANCH = "fix\/fail-closed-preview-db-isolation";/);
  assert.match(
    source,
    /process\.env\.NODE_ENV === "production" &&[\s\S]*?process\.env\.RENDER_SERVICE_ID === STAGING_ORIGIN_BYPASS_SERVICE_ID &&[\s\S]*?process\.env\.RENDER_GIT_BRANCH === STAGING_ORIGIN_BYPASS_BRANCH/,
    "the bypass must require production runtime plus both exact staging identifiers",
  );
  assert.match(
    source,
    /if \(isDedicatedPr371StagingService\(\)\) \{\s*return NextResponse\.next\(\);\s*\}/,
    "only the dedicated staging service may skip origin verification",
  );

  const bypassIndex = source.indexOf("if (isDedicatedPr371StagingService())");
  const originSecretIndex = source.indexOf("const expectedSecret");
  assert.ok(
    bypassIndex >= 0 && originSecretIndex > bypassIndex,
    "the exact staging bypass must occur before the origin-secret requirement",
  );
});
