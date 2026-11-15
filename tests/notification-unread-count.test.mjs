import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/notifications/route.ts", import.meta.url), "utf8");
const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("notification unread count is independent from paginated display results", () => {
  assert.match(route, /countDocuments\(\{[\s\S]*?recipientId: user\._id,[\s\S]*?read: \{ \$ne: true \}/);
  assert.doesNotMatch(route, /notifications\.filter\(\(notification\) => notification\.read !== true\)\.length/);
  assert.match(route, /notifications_recipient_read_created/);\n  assert.match(route, /recipientId: \\{ \\$in: \\[user\\._id, user\\._id\\.toString\\(\\)\\] \\}/);
});

test("notification endpoint validates a bounded page size and cursor", () => {
  assert.match(route, /limit < 1 \|\| limit > 50/);
  assert.match(route, /Invalid notification cursor/);
  assert.match(route, /typeof value\.id !== "string" \|\| !\/\^\[a-fA-F0-9\]\{24\}\$\//);
});

test("notification pages use a stable descending createdAt and _id order", () => {
  assert.match(route, /\.sort\(\{ createdAt: -1, _id: -1 \}\)/);
  assert.match(route, /createdAt: \{ \$lt: createdAt \}/);
  assert.match(route, /createdAt, _id: \{ \$lt: id \}/);
  assert.match(route, /nextCursor/);
  assert.match(route, /hasMore/);
});

test("homepage notification panels render API notifications and provide load-more", () => {
  assert.match(home, /fetch\(`\/api\/notifications\?/);
  assert.match(home, /notificationItems\.map\(item/);
  assert.match(home, /load older notifications/i);
  assert.match(home, /markNotificationRead/);
  assert.doesNotMatch(home, /Seller and customer-service messages will appear here when available/);
});
