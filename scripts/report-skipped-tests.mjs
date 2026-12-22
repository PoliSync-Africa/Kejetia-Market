import { readFileSync } from "node:fs";

const reportPath = process.argv[2];
if (!reportPath) {
  console.error("Usage: node scripts/report-skipped-tests.mjs <tap-report>");
  process.exit(2);
}

const tap = readFileSync(reportPath, "utf8");
const skipped = tap
  .split(/\r?\n/)
  .map((line) => line.match(/^\s*ok \d+ - (.*?) # SKIP (.+)$/))
  .filter(Boolean)
  .map((match) => ({ title: match[1], reason: match[2] }));

const coverage = [
  {
    title: /^catalogue filters effective prices before pagination and respects seller privacy$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^auto-confirm-delivery route authenticates, guards payouts, commits, and rolls back$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^synthetic Paystack payment and refund webhooks are signed, idempotent, and financially consistent$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^real MongoDB pricing audit rollback and concurrency integration \(explicit opt-in\)$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^real MongoDB payout accounting integration \(explicit opt-in\)$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^open marketplace allows browsing and seller contact but rejects cart, new platform orders and buyer payments$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^Super Admin delivery tracking API enforces recent MFA and returns correctly filtered synthetic records$/,
    workflow: ".github/workflows/ci.yml — Delivery timeout API integration (isolated MongoDB)",
  },
  {
    title: /^vendor subscription cron expires profiles, deactivates only active listings, anchors transition once, and releases failed reminder claims$/,
    workflow: ".github/workflows/vendor-subscription-integration.yml — Vendor subscription lifecycle (isolated MongoDB)",
  },
  {
    title: /^verified subscription webhook renews an expired seller and restores only expiry-disabled listings during a concurrent cron run$/,
    workflow: ".github/workflows/vendor-subscription-integration.yml — Vendor subscription lifecycle (isolated MongoDB)",
  },
];

if (skipped.length === 0) {
  console.log("Skipped-test audit: no skipped tests in the standard test run.");
  console.log("Integration tests are registered only when their required isolated test services are configured; CI runs them in dedicated integration steps.");
  process.exit(0);
}

console.log(`Skipped-test audit: ${skipped.length} skipped test(s) in the standard test run.`);

let unclassified = 0;
for (const item of skipped) {
  const match = coverage.find((entry) => entry.title.test(item.title));
  if (!match) {
    unclassified += 1;
    console.error(`UNCLASSIFIED SKIP: ${item.title}\n  reason: ${item.reason}`);
    continue;
  }
  console.log(`- ${item.title}\n  skip reason: ${item.reason}\n  dedicated coverage: ${match.workflow}`);
}

if (unclassified > 0) {
  console.error(`Found ${unclassified} skipped test(s) without an explicit dedicated-workflow mapping.`);
  process.exit(1);
}

console.log("All skipped tests are explicitly classified and mapped to dedicated integration coverage.");
