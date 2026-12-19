import type { Db } from "mongodb";
import { ObjectId } from "mongodb";

type BillingNoticeInput = {
  userId: unknown;
  reference: string;
  amountGhs: number;
  plan: "monthly" | "yearly";
  periodEndAt?: Date | string | null;
};

type VendorBillingOutboxRecord = {
  _id: string;
  userId: ObjectId;
  reference: string;
  amountGhs: number;
  plan: "monthly" | "yearly";
  periodEndAt?: Date | null;
  status: "pending" | "sending" | "sent" | "failed" | "skipped";
  attempts: number;
  nextAttemptAt?: Date | null;
  leaseUntil?: Date;
  smsStatus?: string;
  sentAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function asObjectId(value: unknown) {
  if (value instanceof ObjectId) return value;
  const text = typeof value === "string" ? value : "";
  return ObjectId.isValid(text) ? new ObjectId(text) : null;
}

async function sendBillingSms(phone: string, message: string) {
  const apiKey = process.env.ARKESEL_API_KEY;
  const sender = process.env.ARKESEL_SENDER_ID;
  if (!apiKey || !sender) return false;
  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ sender, message, recipients: [phone] }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const data: unknown = await response.json().catch(() => null);
    const status = data && typeof data === "object" ? (data as { status?: unknown }).status : null;
    return response.ok && status === "success";
  } catch {
    return false;
  }
}

/**
 * Best-effort customer communications after a verified payment. The payment
 * transaction remains authoritative; notification/provider failures never undo it.
 */
export async function createVendorBillingNotification(db: Db, input: BillingNoticeInput) {
  const userId = asObjectId(input.userId);
  if (!userId || !/^vendor-sub-[a-f0-9]{24}-[a-f0-9]+$/i.test(input.reference) ||
      !Number.isFinite(input.amountGhs) || input.amountGhs <= 0) return;
  const key = `vendor-subscription-paid:${input.reference}`;
  const planLabel = input.plan === "yearly" ? "annual" : "monthly";
  const end = input.periodEndAt ? new Date(input.periodEndAt) : null;
  const until = end && Number.isFinite(end.getTime()) ? ` Your access is active until ${end.toISOString().slice(0, 10)}.` : "";
  const body = `Your Kejetia Online Mall vendor subscription payment of GH₵${input.amountGhs.toFixed(2)} was confirmed for the ${planLabel} plan.${until}`;
  const outbox = db.collection<VendorBillingOutboxRecord>("vendor_billing_notification_outbox");
  try {
    await outbox.updateOne({ _id: key }, {
      $setOnInsert: { _id: key, userId, reference: input.reference, amountGhs: input.amountGhs, plan: input.plan, periodEndAt: input.periodEndAt ? new Date(input.periodEndAt) : null, status: "pending", attempts: 0, createdAt: new Date(), updatedAt: new Date(), nextAttemptAt: new Date() }
    }, { upsert: true });
    const now = new Date();
    const claim = await outbox.findOneAndUpdate({
      _id: key,
      $or: [
        { status: { $in: ["pending", "failed"] }, nextAttemptAt: { $lte: now }, attempts: { $lt: 5 } },
        { status: "sending", leaseUntil: { $lte: now }, attempts: { $lt: 5 } }
      ]
    }, {
      $set: { status: "sending", leaseUntil: new Date(now.getTime() + 60_000), updatedAt: now },
      $inc: { attempts: 1 }
    }, { returnDocument: "after" });
    if (!claim) return;
  try {
    await db.collection("notifications").updateOne({ key }, {
      $setOnInsert: {
        key, recipientId: userId, type: "vendor_subscription_paid",
        title: "Vendor subscription payment confirmed",
        body, message: body, link: "/seller/subscription", read: false, createdAt: new Date()
      }
    }, { upsert: true });
  } catch {
    await outbox.updateOne({ _id: key, status: "sending" }, { $set: { status: "failed", smsStatus: "notification_persistence_failed", nextAttemptAt: new Date(Date.now() + 60_000), updatedAt: new Date() }, $unset: { leaseUntil: "" } });
    return;
  }

    const user = await db.collection("users").findOne({ _id: userId }, { projection: { phone: 1 } });
    const phone = typeof user?.phone === "string" ? user.phone.trim() : "";
    const sent = phone ? await sendBillingSms(phone, body) : false;
    const completedAt = new Date();
    const attempts = Number(claim.attempts || 1);
    const retryDelayMs = Math.min(6 * 60 * 60_000, 5 * 60_000 * (2 ** Math.max(0, attempts - 1)));
    await outbox.updateOne({ _id: key, status: "sending" }, {
      $set: {
        status: sent ? "sent" : phone ? "failed" : "skipped",
        smsStatus: sent ? "sent" : phone ? "provider_error" : "phone_missing",
        sentAt: sent ? completedAt : null,
        nextAttemptAt: sent || !phone ? null : new Date(completedAt.getTime() + retryDelayMs),
        updatedAt: completedAt
      },
      $unset: { leaseUntil: "" }
    });
  } catch {
    // Leave verified payment state untouched if notification persistence fails.
  }
}

export async function retryPendingVendorBillingNotifications(db: Db, limit = 50) {
  const now = new Date();
  const due = await db.collection("vendor_billing_notification_outbox").find({
    status: "failed", attempts: { $lt: 5 }, nextAttemptAt: { $lte: now },
    userId: { $type: "objectId" }, reference: { $type: "string" }, amountGhs: { $type: "number" },
    plan: { $in: ["monthly", "yearly"] }
  }).sort({ nextAttemptAt: 1, createdAt: 1 }).limit(Math.max(1, Math.min(100, limit))).toArray();
  let retried = 0;
  for (const item of due) {
    await createVendorBillingNotification(db, {
      userId: item.userId, reference: item.reference, amountGhs: Number(item.amountGhs),
      plan: item.plan, periodEndAt: item.periodEndAt ?? null
    });
    retried += 1;
  }
  return { scanned: due.length, retried };
}
