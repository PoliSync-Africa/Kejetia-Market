import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const schedules = [
  {
    workflow: "../.github/workflows/auto-confirm-delivery-timeout.yml",
    route: "../src/app/api/cron/auto-confirm-delivery/route.ts",
    endpoint: "/api/cron/auto-confirm-delivery"
  },
  {
    workflow: "../.github/workflows/expire-unpaid-orders.yml",
    route: "../src/app/api/cron/expire-unpaid-orders/route.ts",
    endpoint: "/api/cron/expire-unpaid-orders"
  },
  {
    workflow: "../.github/workflows/retry-order-emails.yml",
    route: "../src/app/api/cron/retry-order-emails/route.ts",
    endpoint: "/api/cron/retry-order-emails"
  },
  {
    workflow: "../.github/workflows/purge-scheduled-account-deletions.yml",
    route: "../src/app/api/cron/purge-scheduled-account-deletions/route.ts",
    endpoint: "/api/cron/purge-scheduled-account-deletions"
  },
  {
    workflow: "../.github/workflows/expire-jobs-careers.yml",
    route: "../src/app/api/cron/expire-jobs-careers/route.ts",
    endpoint: "/api/cron/expire-jobs-careers"
  },
  {
    workflow: "../.github/workflows/send-birthday-wishes.yml",
    route: "../src/app/api/cron/send-birthday-wishes/route.ts",
    endpoint: "/api/cron/send-birthday-wishes"
  }
];

test("scheduled cron jobs call the direct Render origin and match an authenticated API route", () => {
  for (const item of schedules) {
    const workflow = read(item.workflow);
    const route = read(item.route);
    assert.ok(workflow.includes("https://kejetia-market.onrender.com" + item.endpoint), item.workflow);
    assert.ok(!workflow.includes("https://kejetiaonlinemall.com/api/cron/"), item.workflow + " must bypass the public Cloudflare proxy");
    assert.ok(workflow.includes("--request POST"), item.workflow + " must call the protected cron endpoint using POST");
    assert.ok(workflow.includes('Authorization: Bearer $CRON_SECRET'), item.workflow + " must include the cron bearer token");
    assert.match(route, /export async function POST\(request: Request\)/, item.route);
    assert.match(route, /if \(!authorized\(request\)\)/, item.route);
    assert.match(route, /timingSafeEqual/, item.route);
  }
});

test("birthday cron supplies origin verification for the currently deployed Render middleware", () => {
  const workflow = read("../.github/workflows/send-birthday-wishes.yml");
  assert.match(workflow, /ORIGIN_VERIFY_SECRET: \$\{\{ secrets\.ORIGIN_VERIFY_SECRET \}\}/);
  assert.match(workflow, /if \[ -z "\$ORIGIN_VERIFY_SECRET" \]/);
  assert.match(workflow, /x-kejetia-origin-verify: \$ORIGIN_VERIFY_SECRET/);
});

test("scheduled workflows fail fast when CRON_SECRET is empty", () => {
  for (const item of schedules) {
    const workflow = read(item.workflow);
    assert.match(workflow, /if \[ -z "\$CRON_SECRET" \]/, item.workflow);
    assert.match(workflow, /Missing repository Actions secret: CRON_SECRET/, item.workflow);
  }
});
