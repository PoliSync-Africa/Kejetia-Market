import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("public catalogue and visual search do not expose seller SKUs or raw product documents", () => {
  const publicProduct = read("../src/lib/public-product.ts");
  const imageSearch = read("../src/app/api/products/image-search/route.ts");
  const catalogue = read("../src/app/api/products/route.ts");
  assert.doesNotMatch(publicProduct, /\n\s*"sku",/);
  assert.match(imageSearch, /toPublicProduct\(publicSource/);
  assert.doesNotMatch(imageSearch, /found\.map\(item\s*=>\s*\(\{\s*\.\.\.item/);
  assert.match(catalogue, /toPublicProduct\(item,/);
});

test("catalogue and image search load seller profile details only for relevant matches or returned products", () => {
  const catalogue = read("../src/app/api/products/route.ts");
  const imageSearch = read("../src/app/api/products/image-search/route.ts");
  assert.match(catalogue, /from: "users"/);
  assert.match(catalogue, /const pageSellerIds = \[\.\.\.new Set\(items\.map/);
  assert.match(imageSearch, /from: "users"/);
  assert.match(imageSearch, /const pageSellerIds = \[\.\.\.new Set\(found\.map/);
  assert.doesNotMatch(catalogue, /seller_profiles"\)\.distinct\(/);
  assert.doesNotMatch(imageSearch, /seller_profiles"\)\.distinct\(/);
  assert.match(catalogue, /calculateProductPricing/);
  assert.match(catalogue, /__effectivePrice/);
  assert.match(catalogue, /requiresEffectivePriceBeforePagination/);
  assert.match(catalogue, /\.\.\.\(!requiresEffectivePriceBeforePagination \? pricingStages : \[\]\)/);
});

test("public in-stock filtering requires a known positive stock quantity", () => {
  const route = read("../src/app/api/products/route.ts");
  const home = read("../src/app/HomePageClient.tsx");
  assert.match(route, /\$and: \[\{ \$isNumber: "\$stock" \}, \{ \$gt: \["\$stock", 0\] \}\]/);
  assert.match(home, /stockStatus === "in-stock" \? typeof stock === "number" && stock > 0/);
  assert.match(home, /disabled=\{typeof productRecord\.stock !== "number" \|\| productRecord\.stock < 1\}/);
  assert.match(home, /Stock unconfirmed/);
});

test("settings and finance use the canonical 5 percent platform commission constant", () => {
  const payments = read("../src/lib/payments.ts");
  const settings = read("../src/app/api/admin/settings/route.ts");
  const finance = read("../src/app/api/admin/finance/overview/route.ts");
  assert.match(payments, /DEFAULT_PLATFORM_FEE_BPS = 500/);
  assert.match(settings, /platformFeePercent: DEFAULT_PLATFORM_FEE_BPS \/ 100/);
  assert.match(finance, /commissionBps: DEFAULT_PLATFORM_FEE_BPS/);
  assert.match(finance, /commissionRatePercent: DEFAULT_PLATFORM_FEE_BPS \/ 100/);
});

test("product inventory exposes filters for every status shown in its counts", () => {
  const route = read("../src/app/api/admin/products/route.ts");
  const page = read("../src/app/admin/products/page.tsx");
  assert.match(route, /\["all", "active", "suspended", "pending_review", "removed"\]/);
  assert.match(page, /value="pending_review">Pending review/);
  assert.match(page, /value="removed">Removed/);
  assert.match(page, /data\.counts\.pending_review/);
  assert.match(page, /data\.counts\.removed/);
});

test("staff operational panel access is explicitly permission-gated and mutations remain Super Admin-only", () => {
  const auth = read("../src/lib/auth.ts");
  const panelAuth = read("../src/lib/admin-panel-auth.ts");
  const staffPage = read("../src/app/admin/staff/page.tsx");
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  for (const permission of ["orders:read", "products:read", "settings:read", "finance:read", "audit:read"]) {
    assert.ok(auth.includes(permission), permission);
    assert.ok(staffPage.includes(permission), permission);
    assert.ok(menu.includes(permission), permission);
  }
  assert.match(panelAuth, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(panelAuth, /hasPermission\(user, permission\)/);
  assert.match(read("../src/app/api/admin/products/route.ts"), /export async function PATCH\(request: Request\)[\s\S]*?getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(read("../src/app/api/admin/settings/route.ts"), /export async function PATCH\(request: Request\)[\s\S]*?getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
});

test("staff inventory and settings views remain read-only and MFA expiry offers a step-up path", () => {
  const productsPage = read("../src/app/admin/products/page.tsx");
  const settingsPage = read("../src/app/admin/settings/page.tsx");
  for (const path of [
    "../src/app/admin/orders/page.tsx",
    "../src/app/admin/products/page.tsx",
    "../src/app/admin/settings/page.tsx",
    "../src/app/admin/finance/page.tsx",
    "../src/app/admin/audit-logs/page.tsx"
  ]) {
    assert.match(read(path), /\/super-admin\/step-up/);
  }
  assert.match(productsPage, /data\.accessLevel==="staff"\?<span>Read only/);
  assert.match(settingsPage, /data\.accessLevel==="staff" \? <div/);
});

test("workspace menu avoids privileged session lookups on every closed public page", () => {
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  assert.match(menu, /if \(!isAdministrativeRoute && !open\)/);
  assert.match(menu, /\[pathname, open\]/);
  assert.match(menu, /Promise\.all\(\[/);
});

test("preview origin exception is limited to the current non-main Render host", () => {
  const middleware = read("../src/middleware.ts");
  assert.match(middleware, /renderGitBranch !== "main"/);
  assert.match(middleware, /forwardedHost === request\.nextUrl\.host\.toLowerCase\(\)/);
  assert.match(middleware, /forwardedHost\.endsWith\("\.onrender\.com"\)/);
  assert.match(middleware, /PUBLIC_ORIGIN_HOSTS\.has\(forwardedHost\)/);
});
