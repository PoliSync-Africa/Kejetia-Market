import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/notifications/route.ts", import.meta.url), "utf8");

test("notification badge counts all unread records independently from the 100-item display limit", () => {
  assert.match(route, /find\(\{ recipientId: user\._id \}\)[\s\S]*?\.limit\(100\)/);
  assert.match(route, /countDocuments\(\{[\s\S]*?recipientId: user\._id,[\s\S]*?read: \{ \$ne: true \}/);
  assert.doesNotMatch(route, /notifications\.filter\(\(notification\) => notification\.read !== true\)\.length/);
  assert.match(route, /notifications_recipient_read_created/);
});
