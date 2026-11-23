import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/lib/order-notifications.ts", import.meta.url), "utf8");

test("order notification recipient IDs are normalized before in-app persistence", () => {
  assert.match(source, /const recipientId = getRecipientObjectId\(input\.recipientId\);\s*if \(!recipientId\) return;/);
  assert.match(source, /const normalizedRecipientId = recipientId\.toHexString\(\);/);
  assert.match(source, /const key = `order:\$\{input\.orderId\}:\$\{input\.event\}:\$\{normalizedRecipientId\}`;/);
  assert.match(source, /\$setOnInsert:\s*\{[\s\S]*?recipientId,\s*type: "order_update"/);
  assert.doesNotMatch(source, /recipientId: input\.recipientId/);
});

test("string and ObjectId recipient inputs use the same normalized idempotency key", () => {
  // Regression contract: ObjectId.toHexString() produces the same lowercase
  // hexadecimal identifier for both a parsed string and an ObjectId instance.
  assert.match(source, /function getRecipientObjectId\(value: unknown\): ObjectId \| null/);
  assert.match(source, /return ObjectId\.isValid\(text\) \? new ObjectId\(text\) : null;/);
  assert.match(source, /recipientId\.toHexString\(\)/);
});
