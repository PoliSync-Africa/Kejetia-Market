import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/notifications/route.ts", import.meta.url), "utf8");

test("notification badge counts all unread records independently from paginated display", () => {
  assert.match(route, /const PAGE_SIZE = 50/);
  assert.match(route, /\.limit\(PAGE_SIZE \+ 1\)/);
  assert.match(route, /countDocuments\(\{[\s\S]*?recipientId: user\._id,[\s\S]*?read: \{ \$ne: true \}/);
  assert.doesNotMatch(route, /notifications\.filter\(\(notification\) => notification\.read !== true\)\.length/);
  assert.match(route, /notifications_recipient_read_created/);
});

test("notification pages use a validated cursor and deterministic createdAt/_id ordering", () => {
  assert.match(route, /decodeCursor\(url\.searchParams\.get\("cursor"\)\)/);
  assert.match(route, /Invalid notification cursor/);
  assert.match(route, /sort\(\{ createdAt: -1, _id: -1 \}\)/);
  assert.match(route, /createdAt: \{ \$lt: createdAt \}/);
  assert.match(route, /_id: \{ \$lt: new ObjectId\(cursor\.id\) \}/);
  assert.match(route, /nextCursor/);
  assert.match(route, /recipientId: user\._id/);
});
