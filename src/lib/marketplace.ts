import type { Db, ClientSession, ObjectId } from "mongodb";

export const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "partially_fulfilled",
  "delivered",
  "cancelled",
  "refunded"
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export async function ensureMarketplaceIndexes(db: Db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true, sparse: true, name: "user_email_unique" }),
    db.collection("users").createIndex({ googleSubject: 1 }, { unique: true, sparse: true, name: "user_google_subject_unique" }),
    db.collection("users").createIndex({ phone: 1 }, { unique: true, sparse: true, name: "user_phone_unique" }),
    db.collection("sessions").createIndex({ tokenHash: 1 }, { unique: true, name: "session_token_unique" }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "session_expiry" }),
    db.collection("carts").createIndex({ userId: 1 }, { unique: true, name: "cart_user_unique" }),
    db.collection("orders").createIndex({ buyerId: 1, createdAt: -1 }, { name: "orders_buyer_recent" }),
    db.collection("orders").createIndex({ "items.sellerId": 1, createdAt: -1 }, { name: "orders_seller_recent" }),
    db.collection("orders").createIndex({ status: 1, createdAt: -1 }, { name: "orders_status_recent" }),
    db.collection("payment_events").createIndex({ key: 1 }, { unique: true, name: "payment_event_unique" }),
    db.collection("financial_ledger").createIndex({ orderId: 1, createdAt: -1 }, { name: "ledger_order_recent" }),
    db.collection("push_subscriptions").createIndex({ endpoint: 1 }, { unique: true, name: "push_subscriptions_endpoint_unique" }),
    db.collection("push_subscriptions").createIndex({ userId: 1, updatedAt: -1 }, { name: "push_subscriptions_user_updated" }),
    db.collection("push_notification_outbox").createIndex({ status: 1, nextAttemptAt: 1, createdAt: 1 }, { name: "push_notification_outbox_due" })
  ]);
}

export function assertQuantity(value: unknown) {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= 999 ? quantity : null;
}

export function calculateOrderTotal(items: Array<{ quantity: number; unitPrice: number }>) {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

export async function restoreOrderInventory(db: Db, orderId: ObjectId, session: ClientSession) {
  const order = await db.collection("orders").findOne({ _id: orderId }, { session });
  if (!order || order.inventoryRestored === true || !Array.isArray(order.items)) return false;

  for (const item of order.items) {
    const result = await db.collection("products").updateOne(
      { _id: item.productId },
      { $inc: { stock: item.quantity }, $set: { updatedAt: new Date() } },
      { session }
    );
    if (result.matchedCount !== 1) throw new Error("Unable to restore product inventory.");
  }

  const claim = await db.collection("orders").updateOne(
    { _id: orderId, inventoryRestored: { $ne: true } },
    { $set: { inventoryRestored: true, updatedAt: new Date() } },
    { session }
  );
  if (claim.modifiedCount !== 1) throw new Error("Inventory restoration already claimed.");
  return true;
}
