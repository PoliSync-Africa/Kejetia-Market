import test from "node:test";
import assert from "node:assert/strict";
import { createECDH } from "node:crypto";

test("VAPID configuration accepts a matching P-256 key pair and rejects mismatches", async () => {
  const original = {
    publicKey: process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT
  };
  try {
    const first = createECDH("prime256v1");
    first.generateKeys();
    const second = createECDH("prime256v1");
    second.generateKeys();
    process.env.VAPID_PUBLIC_KEY = first.getPublicKey().toString("base64url");
    process.env.VAPID_PRIVATE_KEY = first.getPrivateKey().toString("base64url");
    process.env.VAPID_SUBJECT = "https://kejetiaonlinemall.com/";
    const { isWebPushConfigured } = await import("../src/lib/web-push.ts");
    assert.equal(isWebPushConfigured(), true);
    process.env.VAPID_PRIVATE_KEY = second.getPrivateKey().toString("base64url");
    assert.equal(isWebPushConfigured(), false);
  } finally {
    if (original.publicKey === undefined) delete process.env.VAPID_PUBLIC_KEY; else process.env.VAPID_PUBLIC_KEY = original.publicKey;
    if (original.privateKey === undefined) delete process.env.VAPID_PRIVATE_KEY; else process.env.VAPID_PRIVATE_KEY = original.privateKey;
    if (original.subject === undefined) delete process.env.VAPID_SUBJECT; else process.env.VAPID_SUBJECT = original.subject;
  }
});

test("push delivery is queued for the authenticated cron worker rather than awaited in order processing", async () => {
  const { readFileSync } = await import("node:fs");
  const notifications = readFileSync(new URL("../src/lib/order-notifications.ts", import.meta.url), "utf8");
  const cron = readFileSync(new URL("../src/app/api/cron/retry-order-pushes/route.ts", import.meta.url), "utf8");
  assert.match(notifications, /push_notification_outbox/);
  assert.match(notifications, /retryPendingOrderPushes/);
  assert.doesNotMatch(notifications, /await sendPushToRecipient\(db, recipientId/);
  assert.match(cron, /timingSafeEqual/);
  assert.match(cron, /retryPendingOrderPushes\(db, 50\)/);
});
