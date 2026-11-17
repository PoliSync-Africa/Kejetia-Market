import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

test("application VAPID validation accepts a matching P-256 pair and rejects mismatches", () => {
  const script = `
    import { createECDH } from "node:crypto";
    const first = createECDH("prime256v1");
    first.generateKeys();
    const second = createECDH("prime256v1");
    second.generateKeys();
    process.env.VAPID_PUBLIC_KEY = first.getPublicKey().toString("base64url");
    process.env.VAPID_PRIVATE_KEY = first.getPrivateKey().toString("base64url");
    process.env.VAPID_SUBJECT = "https://kejetiaonlinemall.com/";
    const { isWebPushConfigured } = await import("./src/lib/web-push.ts");
    if (!isWebPushConfigured()) throw new Error("Matching VAPID key pair was rejected.");
    process.env.VAPID_PRIVATE_KEY = second.getPrivateKey().toString("base64url");
    if (isWebPushConfigured()) throw new Error("Mismatched VAPID key pair was accepted.");
  `;
  execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", script], {
    cwd: process.cwd(),
    env: { ...process.env, VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "", VAPID_SUBJECT: "" },
    stdio: "pipe"
  });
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
