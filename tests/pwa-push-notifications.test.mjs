import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("push subscription endpoints require authentication and bounded validated input", () => {
  const route = read("../src/app/api/push/subscribe/route.ts");
  assert.match(route, /getCurrentUser/);
  assert.match(route, /readJsonObjectLimited\(request, 16 \* 1024\)/);
  assert.match(route, /normalizePushEndpoint/);
  assert.match(route, /validatePushKeys/);
  assert.match(route, /userId: user\._id/);
});

test("web push delivery uses server-only VAPID credentials and authenticated encryption", () => {
  const push = read("../src/lib/web-push.ts");
  assert.match(push, /VAPID_PUBLIC_KEY/);
  assert.match(push, /VAPID_PRIVATE_KEY/);
  assert.match(push, /VAPID_SUBJECT/);
  assert.match(push, /prime256v1/);
  assert.match(push, /aes-128-gcm/);
  assert.match(push, /Content-Encoding/);
  assert.match(push, /Authorization: vapid/);
  assert.match(push, /trustedPushService/);
  assert.match(push, /response\.status === 404 \|\| response\.status === 410/);
});

test("service worker uses generic push copy and safely handles notification clicks", () => {
  const worker = read("../public/sw.js");
  assert.match(worker, /addEventListener\("push"/);
  assert.match(worker, /showNotification/);
  assert.match(worker, /addEventListener\("notificationclick"/);
  assert.match(worker, /startsWith\("\/\/"\)/);
  assert.match(worker, /"Kejetia Online Mall"/);
  assert.match(worker, /"You have an update\. Open the app to view it\."/);
  assert.doesNotMatch(worker, /data\.body/);
  assert.doesNotMatch(worker, /data\.title/);
});

test("order events trigger best-effort push without changing order authority", () => {
  const notifications = read("../src/lib/order-notifications.ts");
  assert.match(notifications, /sendPushToRecipient/);
  assert.match(notifications, /notificationPersisted = notificationWrite\.acknowledged === true/);
  assert.match(notifications, /if \(notificationPersisted\)/);
  assert.match(notifications, /Re-enqueue idempotently every time/);
  assert.match(notifications, /Push delivery is best-effort/);
  assert.match(notifications, /sendPendingOrderEmail/);
});

test("push opt-in is explicit and disabled when VAPID is not configured", () => {
  const component = read("../src/components/PwaPushNotifications.tsx");
  assert.match(component, /Notification\.requestPermission\(\)/);
  assert.match(component, /Enable notifications/);
  assert.match(component, /Push notifications are not currently available/);
  assert.match(component, /pathname !== "\/"/);
  assert.match(component, /Sign in to manage your order notification preferences/);
  assert.match(component, /installfirst/);
  assert.match(component, /device&amp;apos;s|device&apos;s home screen/);
  assert.match(component, /Dismiss notification setup guidance/);
  assert.match(component, /INSTALL_FIRST_DISMISSAL_KEY/);
  assert.match(component, /localStorage\.setItem\(INSTALL_FIRST_DISMISSAL_KEY, "true"\)/);
});
