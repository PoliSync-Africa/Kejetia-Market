import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("audit-log views and CSV exports are recorded outside the log being inspected", async () => {
  const source = await readFile(new URL("../src/app/api/admin/audit-logs/route.ts", import.meta.url), "utf8");
  const start = source.indexOf("export async function GET");
  assert.ok(start >= 0);
  const handler = source.slice(start);

  // Preserve the repository's established dedicated audit-log access collection.
  assert.match(handler, /collection\("admin_audit_access_log"\)\.insertOne/);
  assert.match(handler, /admin_audit_log_viewed/);
  assert.match(handler, /admin_audit_log_exported/);
  assert.match(handler, /filtersApplied:\s*\{/);
  assert.match(handler, /query:\s*Boolean\(q\)/);
  assert.match(handler, /status:\s*503/);
  assert.match(handler, /Cache-Control.*no-store/s);

  const accessLogStart = handler.indexOf('collection("admin_audit_access_log").insertOne');
  const accessLogEnd = handler.indexOf("});", accessLogStart);
  const accessLogPayload = handler.slice(accessLogStart, accessLogEnd);
  assert.doesNotMatch(accessLogPayload, /\bq\s*,|searchQuery:\s*q|actorId:\s*actorId/);
});
