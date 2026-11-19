import { ObjectId, type Db } from "mongodb";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo-email";
import { sendPushToRecipient } from "@/lib/web-push";

export type OrderNotificationInput = {
  recipientId: unknown;
  orderId: string;
  event: string;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
};

type EmailOutboxEvent = {
  _id: string;
  recipientId: ObjectId;
  orderId: string;
  event: string;
  title: string;
  message: string;
  status: "pending" | "sending" | "sent" | "failed" | "exhausted" | "skipped";
  attempts: number;
  createdAt: Date;
  nextAttemptAt: Date;
  leaseUntil?: Date;
  sentAt?: Date;
  lastAttemptAt?: Date;
  lastErrorAt?: Date;
  skippedAt?: Date;
};

const MAX_EMAIL_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 3 * 60 * 60_000];
const MAX_PUSH_ATTEMPTS = 5;
const PUSH_RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 3 * 60 * 60_000];

type PushOutboxEvent = {
  _id: string;
  recipientId: ObjectId;
  message: { title: string; body: string; url: string; tag: string };
  status: "pending" | "sending" | "sent" | "failed" | "exhausted";
  attempts: number;
  createdAt: Date;
  nextAttemptAt: Date;
  leaseUntil?: Date;
};

function getRecipientObjectId(value: unknown): ObjectId | null {
  if (value instanceof ObjectId) return value;
  const text = typeof value === "string" ? value : "";
  return ObjectId.isValid(text) ? new ObjectId(text) : null;
}

async function sendPendingOrderEmail(db: Db, key: string) {
  const now = new Date();
  const outbox = db.collection<EmailOutboxEvent>("order_email_outbox");
  const claim = await outbox.findOneAndUpdate(
    {
      _id: key,
      attempts: { $lt: MAX_EMAIL_ATTEMPTS },
      $or: [
        { status: { $in: ["pending", "failed"] }, nextAttemptAt: { $lte: now } },
        { status: "sending", leaseUntil: { $lte: now } }
      ]
    },
    {
      $set: { status: "sending", leaseUntil: new Date(now.getTime() + 60_000), lastAttemptAt: now },
      $inc: { attempts: 1 }
    },
    { returnDocument: "after" }
  );
  if (!claim) return false;

  const user = await db.collection("users").findOne(
    { _id: claim.recipientId },
    { projection: { email: 1, emailVerificationRequired: 1 } }
  );
  const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  if (!email || user?.emailVerificationRequired === true) {
    await outbox.updateOne(
      { _id: key, status: "sending" },
      { $set: { status: "skipped", skippedAt: new Date() }, $unset: { leaseUntil: "" } }
    );
    return false;
  }

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://kejetiaonlinemall.com").replace(/\/$/, "");
  try {
    await sendBrevoEmail({
      to: email,
      subject: claim.title.slice(0, 180),
      textContent: `${claim.message}\n\nView your orders: ${baseUrl}/orders\n\nKejetia Online Mall`,
      htmlContent: `<p>${escapeHtml(claim.message)}</p><p><a href="${baseUrl}/orders">View your orders</a></p><p>Kejetia Online Mall</p>`
    });
    await outbox.updateOne(
      { _id: key, status: "sending" },
      { $set: { status: "sent", sentAt: new Date() }, $unset: { leaseUntil: "", lastErrorAt: "" } }
    );
    return true;
  } catch {
    const attempts = Number(claim.attempts || 1);
    const exhausted = attempts >= MAX_EMAIL_ATTEMPTS;
    await outbox.updateOne(
      { _id: key, status: "sending" },
      {
        $set: {
          status: exhausted ? "exhausted" : "failed",
          nextAttemptAt: new Date(Date.now() + RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)]),
          lastErrorAt: new Date()
        },
        $unset: { leaseUntil: "" }
      }
    );
    return false;
  }
}

/**
 * Persist an in-app notification and enqueue a matching transactional email.
 * Email delivery is idempotent and best-effort: failures never undo a verified
 * payment, order, or delivery transition.
 */
export async function createOrderNotification(db: Db, input: OrderNotificationInput) {
  if (!input.recipientId || !input.orderId || !input.event) return;
  // Notifications are queried using the authenticated user's MongoDB ObjectId.
  // Normalize before writing so string IDs cannot create invisible notifications.
  const recipientId = getRecipientObjectId(input.recipientId);
  if (!recipientId) return;
  const normalizedRecipientId = recipientId.toHexString();
  const key = `order:${input.orderId}:${input.event}:${normalizedRecipientId}`;
  let notificationPersisted = false;
  try {
    const notificationWrite = await db.collection("notifications").updateOne(
      { key },
      {
        $setOnInsert: {
          key,
          recipientId,
          type: "order_update",
          orderId: input.orderId,
          event: input.event,
          title: input.title.slice(0, 120),
          message: input.message.slice(0, 500),
          metadata: input.metadata || {},
          read: false,
          createdAt: new Date()
        }
      },
      { upsert: true }
    );
    // Even if the in-app record already existed, its push outbox write may
    // have failed during an earlier attempt. Re-enqueue idempotently every time.
    notificationPersisted = notificationWrite.acknowledged === true;
  } catch {
    // In-app notification persistence must not change order/payment state.
  }

  if (!recipientId) return;
  if (notificationPersisted) {
    // Persist the push job only. A separate authenticated cron worker performs
    // network delivery so push-provider latency cannot delay order transitions.
    // Push delivery is best-effort and must never change authoritative order state.
    try {
      const pushKey = `push:order:${input.orderId}:${input.event}:${normalizedRecipientId}`;
      await db.collection<PushOutboxEvent>("push_notification_outbox").updateOne(
        { _id: pushKey },
        {
          $setOnInsert: {
            _id: pushKey,
            recipientId,
            message: {
              title: input.title.slice(0, 120),
              body: input.message.slice(0, 240),
              url: "/orders",
              tag: `order-${input.orderId}-${input.event}`.slice(0, 100)
            },
            status: "pending",
            attempts: 0,
            createdAt: new Date(),
            nextAttemptAt: new Date()
          }
        },
        { upsert: true }
      );
    } catch {
      // Enqueue failure must never change authoritative order/payment state.
      // The notification record remains available for in-app display.
    }
  }
  try {
    const emailKey = `order-email:${input.orderId}:${input.event}:${recipientId.toString()}`;
    const outbox = db.collection<EmailOutboxEvent>("order_email_outbox");
    await outbox.updateOne(
      { _id: emailKey },
      {
        $setOnInsert: {
          _id: emailKey,
          recipientId,
          orderId: input.orderId,
          event: input.event,
          title: input.title.slice(0, 180),
          message: input.message.slice(0, 1500),
          status: "pending",
          attempts: 0,
          createdAt: new Date(),
          nextAttemptAt: new Date()
        }
      },
      { upsert: true }
    );
    await sendPendingOrderEmail(db, emailKey);
  } catch {
    // Keep the order operation authoritative; the scheduled retry handles queued mail.
  }
}

export async function retryPendingOrderEmails(db: Db, limit = 50) {
  const now = new Date();
  const pending = await db.collection<EmailOutboxEvent>("order_email_outbox")
    .find({
      attempts: { $lt: MAX_EMAIL_ATTEMPTS },
      $or: [
        { status: { $in: ["pending", "failed"] }, nextAttemptAt: { $lte: now } },
        { status: "sending", leaseUntil: { $lte: now } }
      ]
    })
    .sort({ nextAttemptAt: 1, createdAt: 1 })
    .limit(Math.max(1, Math.min(100, limit)))
    .project<{ _id: string }>({ _id: 1 })
    .toArray();

  let sent = 0;
  for (const item of pending) {
    if (await sendPendingOrderEmail(db, item._id)) sent += 1;
  }
  return { scanned: pending.length, sent };
}

/** Deliver due push jobs from the durable outbox. Called by the authenticated cron route. */
export async function retryPendingOrderPushes(db: Db, limit = 50) {
  const now = new Date();
  const outbox = db.collection<PushOutboxEvent>("push_notification_outbox");

  // Repair the gap where an in-app notification was saved but its push-outbox
  // insert failed. Reconstruct jobs from durable notifications on every worker
  // run; the deterministic key and $setOnInsert make this safe to repeat.
  const recoverable = await db.collection("notifications").find({
    type: "order_update",
    createdAt: { $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
    recipientId: { $type: "objectId" },
    orderId: { $type: "string", $ne: "" },
    event: { $type: "string", $ne: "" }
  }).sort({ createdAt: 1 }).limit(200).project<{
    recipientId: ObjectId; orderId: string; event: string; title?: string; message?: string; createdAt: Date
  }>({ recipientId: 1, orderId: 1, event: 1, title: 1, message: 1, createdAt: 1 }).toArray();

  let recovered = 0;
  for (const notification of recoverable) {
    const pushKey = `push:order:${notification.orderId}:${notification.event}:${notification.recipientId.toHexString()}`;
    const result = await outbox.updateOne(
      { _id: pushKey },
      { $setOnInsert: {
        _id: pushKey,
        recipientId: notification.recipientId,
        message: {
          title: String(notification.title || "Order update").slice(0, 120),
          body: String(notification.message || "Your order has an update.").slice(0, 240),
          url: "/orders",
          tag: `order-${notification.orderId}-${notification.event}`.slice(0, 100)
        },
        status: "pending",
        attempts: 0,
        createdAt: notification.createdAt || now,
        nextAttemptAt: now
      } },
      { upsert: true }
    );
    if (result.upsertedCount === 1) recovered += 1;
  }

  const pending = await outbox.find({
    attempts: { $lt: MAX_PUSH_ATTEMPTS },
    $or: [
      { status: { $in: ["pending", "failed"] }, nextAttemptAt: { $lte: now } },
      { status: "sending", leaseUntil: { $lte: now } }
    ]
  }).sort({ nextAttemptAt: 1, createdAt: 1 })
    .limit(Math.max(1, Math.min(100, limit)))
    .project<{ _id: string }>({ _id: 1 }).toArray();

  let sent = 0;
  let failed = 0;
  let exhausted = 0;
  for (const item of pending) {
    const claimedAt = new Date();
    const claim = await outbox.findOneAndUpdate({
      _id: item._id,
      attempts: { $lt: MAX_PUSH_ATTEMPTS },
      $or: [
        { status: { $in: ["pending", "failed"] }, nextAttemptAt: { $lte: claimedAt } },
        { status: "sending", leaseUntil: { $lte: claimedAt } }
      ]
    }, {
      $set: { status: "sending", leaseUntil: new Date(claimedAt.getTime() + 60_000) },
      $inc: { attempts: 1 }
    }, { returnDocument: "after" });
    if (!claim) continue;

    try {
      const result = await sendPushToRecipient(db, claim.recipientId, claim.message);
      if (!result.configured) throw new Error("Web Push is not configured.");
      // No subscriptions is a completed no-op. Partial delivery is considered
      // complete once at least one device accepts the event; invalid endpoints
      // are pruned by the sender.
      if (result.failed > 0 && result.sent === 0) throw new Error("All push delivery attempts failed.");
      await outbox.updateOne({ _id: item._id, status: "sending" }, {
        $set: { status: "sent", sentAt: new Date(), deliveryResult: { sent: result.sent, failed: result.failed } },
        $unset: { leaseUntil: "" }
      });
      sent += 1;
    } catch {
      const attempts = Number(claim.attempts || 1);
      const isExhausted = attempts >= MAX_PUSH_ATTEMPTS;
      await outbox.updateOne({ _id: item._id, status: "sending" }, {
        $set: {
          status: isExhausted ? "exhausted" : "failed",
          nextAttemptAt: new Date(Date.now() + PUSH_RETRY_DELAYS_MS[Math.min(attempts - 1, PUSH_RETRY_DELAYS_MS.length - 1)]),
          lastErrorAt: new Date()
        },
        $unset: { leaseUntil: "" }
      });
      failed += 1;
      if (isExhausted) exhausted += 1;
    }
  }
  return { scanned: pending.length, sent, failed, exhausted, recovered };
}
