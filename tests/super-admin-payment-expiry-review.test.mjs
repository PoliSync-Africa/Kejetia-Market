import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("payment-expiry review queue is protected by fresh Super Admin MFA and bounded", async () => {
  const route = await read("../src/app/api/super-admin/payment-expiry-review/route.ts");
  assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /"payment\.expiryReviewRequired": true/);
  assert.match(route, /status: "pending_payment"/);
  assert.match(route, /inventoryRestored: \{ \$ne: true \}/);
  assert.match(route, /\.limit\(100\)/);
  assert.match(route, /"payment\.expiryReviewAttempts"/);
  assert.match(route, /"payment\.expiryReviewRetryAfter"/);
});

test("review-note endpoint audits a note but cannot mark payment resolved or release inventory", async () => {
  const route = await read("../src/app/api/super-admin/payment-expiry-review/route.ts");
  const post = route.slice(route.indexOf("export async function POST"));
  assert.match(post, /ObjectId\.isValid\(orderId\)/);
  assert.match(post, /note\.length < 10 \|\| note\.length > 1000/);
  assert.match(post, /"payment\.expiryReviewAudit"/);
  assert.match(post, /reviewedBy: reviewer\.email/);
  assert.match(post, /"payment\.expiryReviewRequired": true/);
  assert.doesNotMatch(post, /restoreOrderInventory|markOrderPaid|status: "cancelled"|inventoryRestored: true/);
  assert.match(post, /payment status remains unresolved/i);
});

test("legacy payment-expiry review remains protected but is not promoted in the direct-sale Super Admin dashboard", async () => {
  const page = await read("../src/app/super-admin/payment-expiry-review/page.tsx");
  const dashboard = await read("../src/app/super-admin/page.tsx");
  const panel = await read("../src/app/super-admin/payment-expiry-review/PaymentExpiryReviewPanel.tsx");
  assert.match(page, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(page, /\/super-admin\/step-up\?next=%2Fsuper-admin%2Fpayment-expiry-review/);
  assert.doesNotMatch(dashboard, /href: "\/super-admin\/payment-expiry-review"/);
  assert.match(panel, /Record audit note/);
  assert.match(panel, /does not mark payment as paid\/failed, cancel an order, or release reserved inventory/);
});

test("expiry cron retains payment-safe late-success and inventory restoration guards", async () => {
  const cron = await read("../src/app/api/cron/expire-unpaid-orders/route.ts");
  assert.match(cron, /providerResult\.status === "paid"/);
  assert.match(cron, /await markOrderPaid\(/);
  assert.match(cron, /providerResult\.status !== "terminal_failure"/);
  assert.match(cron, /Never release inventory while a referenced payment may have succeeded/);
  assert.match(cron, /await restoreOrderInventory\(db, current\._id, session\)/);
  assert.match(cron, /inventoryRestored: \{ \$ne: true \}/);
});

test("expiry review queue preserves first-flagged timestamp across retries", async () => {
  const cron = await read("../src/app/api/cron/expire-unpaid-orders/route.ts");
  const updateStart = cron.indexOf('"payment.expiryReviewReason": reviewReason');
  const updateEnd = cron.indexOf('skipped += 1;', updateStart);
  const update = cron.slice(updateStart, updateEnd);
  assert.match(update, /\$min: \{ "payment\.expiryReviewRequiredAt": new Date\(\) \}/);
  assert.doesNotMatch(update, /"payment\.expiryReviewRequiredAt": new Date\(\),/);
  const reviewRoute = await read("../src/app/api/super-admin/payment-expiry-review/route.ts");
  assert.match(reviewRoute, /\.sort\(\{ "payment\.expiryReviewRequiredAt": 1 \}\)/);
});


test("review-note writes use a typed MongoDB order schema without explicit any casts", async () => {
  const route = await read("../src/app/api/super-admin/payment-expiry-review/route.ts");
  assert.match(route, /type PaymentExpiryReviewOrder = Document &/);
  assert.match(route, /collection<PaymentExpiryReviewOrder>\("orders"\)\.updateOne/);
  assert.match(route, /"payment\.expiryReviewAudit"\?: PaymentExpiryReviewAuditEntry\[\]/);
  assert.doesNotMatch(route, /\bas any\b/);
});
