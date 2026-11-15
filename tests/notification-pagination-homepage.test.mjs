import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homepage = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("homepage notification panel loads stored notifications and supports pagination", () => {
  assert.match(homepage, /fetch\("\/api\/notifications"/);
  assert.match(homepage, /loadMoreNotifications/);
  assert.match(homepage, /notificationsNextCursor/);
  assert.match(homepage, /Load older notifications/);
  assert.match(homepage, /setNotificationsUnreadCount/);
});

test("homepage notification panel supports recipient-scoped mark-as-read API", () => {
  assert.match(homepage, /method: "PATCH"/);
  assert.match(homepage, /JSON\.stringify\(\{ ids: \[id\] \}\)/);
  assert.match(homepage, /notification\.read !== true/);
});


test("notification pagination narrows validated page items before the state updater", () => {
  assert.match(homepage, /const pageItems: unknown\[\]\s*=\s*data\.items;/);
  assert.match(homepage, /const validItems = pageItems\.filter/);
  assert.match(homepage, /const additions = validItems\.filter\(item => !seen\.has\(item\._id\)\)/);
  assert.doesNotMatch(homepage, /data\.items!\.filter/);
});
