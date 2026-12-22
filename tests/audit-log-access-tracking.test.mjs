import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/admin/audit-logs/route.ts", import.meta.url), "utf8");

test("audit log reads and CSV exports record privileged access separately from the log being viewed", () => {
  assert.ok(route.includes('collection("admin_audit_access_log").insertOne'));
  assert.ok(route.includes('action: exportCsv ? "admin_audit_log_exported" : "admin_audit_log_viewed"'));
  assert.ok(route.includes('targetType: "admin_audit_log"'));
  assert.ok(route.includes("resultCount: rows.length"));
  assert.ok(route.includes("filtersApplied"));
  assert.ok(route.includes('format: exportCsv ? "csv" : "json"'));
});

test("audit records do not store raw search terms or sensitive filter values", () => {
  const accessLogStart = route.indexOf('collection("admin_audit_access_log").insertOne');
  assert.notEqual(accessLogStart, -1, "expected privileged access audit write");
  const accessLogBlock = route.slice(accessLogStart, accessLogStart + 900);
  assert.ok(accessLogBlock.includes("Boolean(q)"));
  assert.ok(!accessLogBlock.includes("query: q"));
  assert.ok(!accessLogBlock.includes("email:"));
  assert.ok(!accessLogBlock.includes("phone:"));
});

test("audit-log access is not returned unless its access record is persisted", () => {
  const accessLogStart = route.indexOf('collection("admin_audit_access_log").insertOne');
  const jsonReturn = route.indexOf("return NextResponse.json({", accessLogStart);
  const csvReturn = route.indexOf("return new Response(csvRows", accessLogStart);
  assert.notEqual(accessLogStart, -1);
  assert.ok(route.slice(accessLogStart, accessLogStart + 1400).includes("catch"));
  assert.ok(route.slice(accessLogStart, accessLogStart + 1400).includes("status: 503"));
  assert.ok(jsonReturn > accessLogStart || csvReturn > accessLogStart);
});
