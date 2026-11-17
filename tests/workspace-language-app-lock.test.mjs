import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("workspace menu exposes language and app lock to general, staff, and super-admin workspaces", async () => {
  const menu = await read("../src/components/GlobalWorkspaceMenu.tsx");
  assert.match(menu, /href: "\/settings\/language", label: "Language"/);
  assert.match(menu, /href: "\/settings\/app-lock", label: "App lock & authentication"/);
  assert.match(menu, /href="\/settings\/language"/);
  assert.match(menu, /href="\/settings\/app-lock"/);
});

test("language preferences are account-backed and restricted to supported language values", async () => {
  const page = await read("../src/app/settings/language/page.tsx");
  assert.match(page, /"en", "tw", "fr"/);
  assert.match(page, /\/api\/account\/settings/);
  const route = await read("../src/app/api/account/settings/route.ts");
  assert.match(route, /key === "language" \? \["en", "tw", "fr"\]/);
});

test("app lock verifies account passwords server-side and is mounted globally", async () => {
  const route = await read("../src/app/api/account/app-lock/verify/route.ts");
  assert.match(route, /getCurrentUser\(\)/);
  assert.match(route, /verifyPassword\(password, account\.passwordHash\)/);
  const guard = await read("../src/components/AppLockGuard.tsx");
  assert.match(guard, /kejetia\.app-lock\.v1/);
  assert.match(guard, /aria-modal="true"/);
  const layout = await read("../src/app/layout.tsx");
  assert.match(layout, /<AppLockGuard \/>/);
});
