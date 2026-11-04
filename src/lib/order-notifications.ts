import type { Db } from "mongodb";

export type OrderNotificationInput = {
  recipientId: unknown;
  orderId: string;
  event: string;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
};

/**
 * Persist an in-app notification. The unique event key makes retrying a
 * payment webhook or API request safe and avoids duplicate user alerts.
 * This never sends email/SMS and never changes payment or payout state.
 */
export async function createOrderNotification(db: Db, input: OrderNotificationInput) {
  if (!input.recipientId || !input.orderId || !input.event) return;
  const key = `order:${input.orderId}:${input.event}:${String(input.recipientId)}`;
  try {
    await db.collection("notifications").updateOne(
      { key },
      {
        $setOnInsert: {
          key,
          recipientId: input.recipientId,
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
  } catch {
    // Notification failure must not undo a verified payment or delivery update.
  }
}
