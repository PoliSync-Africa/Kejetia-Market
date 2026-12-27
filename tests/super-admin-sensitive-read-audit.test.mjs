import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("sensitive Super Admin list and configuration reads are audited before data is released", async () => {
  const cases = [
    ["../src/app/api/super-admin/staff/route.ts", "super_admin_staff_list_viewed"],
    ["../src/app/api/super-admin/accounts/route.ts", "super_admin_account_directory_viewed"],
    ["../src/app/api/admin/products/route.ts", "super_admin_product_list_viewed"],
    ["../src/app/api/admin/settings/route.ts", "super_admin_platform_settings_viewed"]
  ];

  for (const [path, action] of cases) {
    const source = await read(path);
    const start = source.indexOf("export async function GET");
    assert.ok(start >= 0, `Expected GET handler in ${path}`);
    const nextHandler = source.indexOf("\nexport async function ", start + 1);
    const handler = source.slice(start, nextHandler < 0 ? source.length : nextHandler);
    assert.match(handler, /admin_audit_log/, `${path} must record privileged read access`);
    assert.ok(handler.includes(action), `${path} must use action ${action}`);
    assert.match(handler, /status:\s*503/, `${path} must fail closed if audit persistence fails`);
    assert.match(source, /NO_STORE\s*=\s*\{[^}]*no-store/s, `${path} must define a no-store response policy`);
    assert.match(handler, /headers:\s*NO_STORE/, `${path} must apply the no-store policy to privileged responses`);
  }

  const accounts = await read("../src/app/api/super-admin/accounts/route.ts");
  const getStart = accounts.indexOf("export async function GET");
  const patchStart = accounts.indexOf("export async function PATCH", getStart);
  const getHandler = accounts.slice(getStart, patchStart);
  assert.ok(
    getHandler.indexOf('collection("admin_audit_log").insertOne') < getHandler.indexOf('users.countDocuments'),
    "account directory access must be audited before personal account queries"
  );
  assert.match(getHandler, /hasSearchQuery:\s*Boolean\(q\)/);
  assert.doesNotMatch(getHandler, /searchQuery:\s*q|query:\s*q/);
});
