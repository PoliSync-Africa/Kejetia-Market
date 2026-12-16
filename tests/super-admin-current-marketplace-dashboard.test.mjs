import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Super Admin workspace reflects the direct-contact marketplace model", () => {
  const dashboard = read("../src/app/super-admin/page.tsx");
  const finance = read("../src/app/admin/finance/page.tsx");
  const orders = read("../src/app/admin/orders/page.tsx");
  const notifications = read("../src/app/super-admin/notifications/page.tsx");
  const workspaceMenu = read("../src/components/GlobalWorkspaceMenu.tsx");

  assert.ok(dashboard.includes("buyers and vendors arrange payment and delivery"));
  assert.ok(dashboard.includes('title: "Vendor subscriptions & platform revenue"'));
  assert.ok(dashboard.includes('title: "Historical order records"'));
  assert.ok(!dashboard.includes('title: "Order disputes"'));
  assert.ok(!dashboard.includes('title: "Mobile Money payout review"'));
  assert.ok(!dashboard.includes('title: "Unpaid payment-expiry review"'));
  assert.ok(!dashboard.includes('title: "Seller reconciliation"'), "seller payout/reconciliation workflows must not be promoted for direct buyer-vendor sales");
  assert.ok(dashboard.includes('"Historical / read-only"'));

  assert.ok(finance.includes("Kejetia does not collect payment for new buyer-to-vendor marketplace sales"));
  assert.ok(orders.includes("New marketplace purchases are arranged directly between buyers and vendors"));
  assert.ok(notifications.includes('label: "Vendor subscriptions & revenue"'));
  assert.ok(notifications.includes('label: "Historical order records"'));
});

test("historical order records remain explicitly read-only in the admin dashboard", () => {
  const dashboard = read("../src/app/super-admin/page.tsx");
  const orders = read("../src/app/admin/orders/page.tsx");
  assert.ok(dashboard.includes('href: "/admin/orders"'));
  assert.ok(orders.includes("This panel does not represent a new Kejetia checkout"));
});
