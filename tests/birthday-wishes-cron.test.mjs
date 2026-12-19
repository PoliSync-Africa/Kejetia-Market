import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/cron/send-birthday-wishes/route.ts");
const middleware = read("../src/middleware.ts");
const workflow = read("../.github/workflows/send-birthday-wishes.yml");

test("birthday wishes cron requires a timing-safe bearer secret before database access", () => {
  assert.match(route, /process\.env\.CRON_SECRET/);
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /if \(!authorized\(request\)\)/);
  assert.ok(route.indexOf("if (!authorized(request))") < route.indexOf("getDatabase()"));
  assert.match(middleware, /"\/api\/cron\/send-birthday-wishes"/);
});

test("birthday wishes are persisted idempotently and include in-app notification fields", () => {
  assert.match(route, /birthdayWishKey\(id\.toHexString\(\), year\)/);
  assert.match(route, /\$setOnInsert: \{ _id: key, userId: id, year/);
  assert.match(route, /type: "birthday_wish"/);
  assert.match(route, /title: "Happy Birthday from Kejetia Online Mall! 🎂"/);
  assert.match(route, /body: "Wishing you a joyful celebration and great success in the year ahead\."/);
  assert.match(route, /link: "\/account", read: false/);
  assert.match(route, /ARKESEL_API_KEY/);
  assert.match(route, /smsFailed > 0 \? 503 : 200/);
  assert.match(route, /smsSkipped/);
  assert.match(route, /sms\.arkesel\.com\/api\/v2\/sms\/send/);
});

test("birthday wishes run daily at 08:00 UTC with both cron and direct-origin secrets", () => {
  assert.match(workflow, /cron: "0 8 \* \* \*"/);
  assert.match(workflow, /secrets\.CRON_SECRET/);
  assert.match(workflow, /Authorization: Bearer \$CRON_SECRET/);
  assert.match(workflow, /secrets\.ORIGIN_VERIFY_SECRET/);
  assert.match(workflow, /x-kejetia-origin-verify: \$ORIGIN_VERIFY_SECRET/);
  assert.match(workflow, /kejetia-market\.onrender\.com\/api\/cron\/send-birthday-wishes/);
  assert.match(workflow, /if \[ -z "\$CRON_SECRET" \]/);
  assert.match(workflow, /if \[ -z "\$ORIGIN_VERIFY_SECRET" \]/);
});
