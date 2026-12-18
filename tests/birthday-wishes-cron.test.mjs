import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/cron/send-birthday-wishes/route.ts");
const workflow = read("../.github/workflows/birthday-wishes.yml");

test("birthday cron is protected by a timing-safe CRON_SECRET bearer check", () => {
  assert.match(route, /process\.env\.CRON_SECRET/);
  assert.match(route, /startsWith\("Bearer "\)/);
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /if \(!authorized\(request\)\)/);
});

test("birthday matching uses YYYY-MM-DD month-day and leap-day fallback", () => {
  assert.match(route, /dateOfBirth\.slice\(5\) === monthDay/);
  assert.match(route, /dateOfBirth\.slice\(5\) === "02-29"/);
  assert.match(route, /monthDay === "03-01" && !isLeapYear\(year\)/);
  assert.match(route, /function isLeapYear\(year: number\)/);
});

test("birthday delivery claims each user once per year and records in-app notification", () => {
  assert.match(route, /lastBirthdayWishYear: \{ \$ne: year \}/);
  assert.match(route, /\$set: \{ lastBirthdayWishYear: year/);
  assert.match(route, /type: "birthday_wish"/);
  assert.match(route, /title: "Happy Birthday from Kejetia Online Mall! 🎂"/);
  assert.match(route, /body: "Wishing you a joyful celebration and great success in the year ahead\."/);
  assert.match(route, /link: "\/account"/);
  assert.match(route, /read: false/);
});

test("birthday cron uses Arkesel and is scheduled for 08:00 UTC", () => {
  assert.match(route, /ARKESEL_API_KEY/);
  assert.match(route, /ARKESEL_SENDER_ID/);
  assert.match(route, /https:\/\/sms\.arkesel\.com\/api\/v2\/sms\/send/);
  assert.match(workflow, /cron: "0 8 \* \* \*"/);
  assert.match(workflow, /\/api\/cron\/send-birthday-wishes/);
  assert.match(workflow, /Authorization: Bearer \$\{CRON_SECRET\}/);
});
