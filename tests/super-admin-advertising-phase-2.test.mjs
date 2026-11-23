import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../src/app/api/super-admin/advertising/route.ts", import.meta.url), "utf8");
const investigationApi = await readFile(new URL("../src/app/api/super-admin/advertising/investigations/[id]/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../src/app/super-admin/advertising/AdvertisingControlCentre.tsx", import.meta.url), "utf8");
const protectedPage = await readFile(new URL("../src/app/super-admin/advertising/page.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../src/app/super-admin/page.tsx", import.meta.url), "utf8");

test("advertising control API requires recent Super Admin MFA for every handler", () => {
  assert.equal((api.match(/await requireRecentSuperAdmin\(\)/g) || []).length, 3);
  assert.match(api, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(investigationApi, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(protectedPage, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
});

test("campaign lifecycle is limited to explicit safe transitions with reason and audit", () => {
  assert.match(api, /"pause", "resume", "end", "approve", "reject", "publish_free", "edit"/);
  assert.match(api, /note\.length < 10/);
  assert.match(api, /!\["paid", "configured", "admin_comped"\]\.includes\(String\(campaign\.billingStatus\)\)/);
  assert.match(api, /advertising_campaign_\$\{String\(action\)\}/);
  assert.match(api, /previousStatus: campaign\.status, nextStatus/);
  assert.match(api, /updatedAt: campaign\.updatedAt \?\? null/);
});

test("performance reports use deduplicated event metrics and leave conversions unavailable", () => {
  assert.match(api, /performance: \{ impressions: performanceImpressions, clicks: performanceClicks, conversions: null/);
  assert.match(api, /impressions: performanceImpressions/);
  assert.match(api, /clicks: performanceClicks/);
  assert.match(api, /deduplicated per consented visitor, campaign, event type, and UTC day/);
  assert.match(api, /Conversions are not instrumented/);
  assert.match(page, /Campaign performance/);
  assert.match(page, /not estimates/);
  assert.match(page, /not a bank settlement reconciliation/);
});

test("fraud investigations require evidence and audited review outcomes", () => {
  assert.match(api, /evidenceSummary\.length < 20/);
  assert.match(api, /evidenceRefs\.length === 0/);
  assert.match(api, /advertising_investigation_opened/);
  assert.match(investigationApi, /advertising_investigation_updated/);
  assert.match(investigationApi, /status === "resolved" && !\["substantiated", "not_substantiated", "inconclusive", "referred"\]/);
  assert.match(investigationApi, /note\.length < 20/);
  assert.match(page, /Allegations are not treated as findings/);
});

test("control centre is linked from the Super Admin dashboard", () => {
  assert.match(dashboard, /href: "\/super-admin\/advertising"/);
});

test("unpaid campaigns cannot be paused into a state that blocks payment processing", () => {
  assert.match(api, /Campaigns must have an eligible billing state before they can be paused/);
  assert.match(api, /!\["paid", "configured", "admin_comped"\]\.includes\(String\(campaign\.billingStatus\)\)/);
  assert.match(api, /Unpaid campaigns must remain eligible for payment processing/);
});

test("campaign and investigation records use server-side pagination with totals", () => {
  assert.ok(api.includes('parsePage("campaignPage")'));
  assert.ok(api.includes('parsePage("investigationPage")'));
  assert.ok(api.includes(".skip((campaignPage - 1) * pageSize).limit(pageSize)"));
  assert.ok(api.includes(".skip((investigationPage - 1) * pageSize).limit(pageSize)"));
  assert.ok(api.includes("totalPages: Math.max(1, Math.ceil(campaignTotal / pageSize))"));
  assert.match(page, /Previous campaigns/);
  assert.match(page, /Next investigations/);
});

test("GHS paid-budget totals exclude other or missing currencies and surface exceptions", () => {
  assert.match(api, /billingStatus: "paid", currency: "GHS", budget: \{ \$type: "number" \}/);
  assert.match(api, /paidCampaignsOtherCurrencyCount: otherCurrencyPaidCount/);
  assert.match(page, /excluded from the GHS total/);
  assert.match(page, /money\(item\.budget, item\.currency\)/);
  assert.match(page, /Currency unknown/);
});

test("Super Admin can approve, edit, reject and publish campaigns free with an audited fee waiver", () => {
  assert.match(api, /action === "publish_free"/);
  assert.match(api, /billingStatus: "admin_comped"/);
  assert.match(api, /adminCompedReason: note/);
  assert.match(api, /advertising_campaign_published_free/);
  assert.match(api, /action === "approve"/);
  assert.match(api, /action === "reject"/);
  assert.match(api, /action === "edit"/);
  assert.match(page, /Create platform campaign/);
  assert.match(page, /Publish free/);
  assert.match(page, /campaignAdminAction\(item,\s*"edit"\)/);
});

test("public advertising feed allows paid campaigns or explicit Super Admin-comped campaigns only", () => {
  const activeApi = readFile(new URL("../src/app/api/advertising/active/route.ts", import.meta.url), "utf8");
  return activeApi.then(source => {
    assert.match(source, /billingStatus: \{ \$in: \["paid", "admin_comped"\] \}/);
    assert.match(source, /pricingApprovedAt: \{ \$exists: true, \$ne: null \}/);
  });
});

test("fee-waived campaigns cannot enter paid checkout", async () => {
  const paymentApi = await readFile(new URL("../src/app/api/advertising/payments/initialize/route.ts", import.meta.url), "utf8");
  assert.match(paymentApi, /campaign\.billingStatus === "admin_comped"/);
  assert.match(paymentApi, /no payment is due/);
});
