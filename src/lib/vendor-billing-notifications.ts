import type { Db } from "mongodb";

type BillingNotice = {
  userId: unknown;
  reference: string;
  plan: "monthly" | "yearly";
  amountSubunit: number;
};

export async function notifyVerifiedVendorBillingPayment(db: Db, input: BillingNotice) {
  const { userId, reference, plan, amountSubunit } = input;
  if (!userId || !/^vendor-sub-[a-f0-9]{24}-[a-f0-9]+$/i.test(reference) ||
      !Number.isSafeInteger(amountSubunit) || amountSubunit <= 0) return { notified: false, reason: "invalid_input" as const };

  const users = db.collection("users");
  const profiles = db.collection("seller_profiles");
  const user = await users.findOne({ _id: userId }, { projection: { firstName: 1, phone: 1 } });
  const profile = await profiles.findOne({ userId, status: "approved" }, { projection: { phone: 1 } });
  if (!user) return { notified: false, reason: "user_missing" as const };

  const now = new Date();
  const amount = (amountSubunit / 100).toFixed(2);
  const planLabel = plan === "yearly" ? "annual" : "monthly";
  const title = "Vendor subscription payment confirmed";
  const body = "Your GH₵" + amount + " " + planLabel + " subscription payment has been verified. Your vendor access has been updated.";
  await db.collection("notifications").updateOne(
    { recipientId: userId, type: "vendor_billing_payment", paymentReference: reference },
    { $setOnInsert: {
      recipientId: userId, type: "vendor_billing_payment", paymentReference: reference,
      title, body, link: "/seller", read: false, createdAt: now
    } },
    { upsert: true }
  );

  const events = db.collection("vendor_billing_notification_events");
  try {
    await events.insertOne({ _id: reference, userId, status: "pending", createdAt: now, updatedAt: now });
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
  }
  const staleBefore = new Date(now.getTime() - 5 * 60 * 1000);
  const claim = await events.updateOne({
    _id: reference,
    $or: [
      { status: "pending" },
      { status: "failed" },
      { status: "sending", claimedAt: { $lte: staleBefore } }
    ]
  }, { $set: { status: "sending", claimedAt: now, updatedAt: now } });
  if (claim.modifiedCount !== 1) return { notified: true, sms: "already_claimed_or_sent" as const };

  const apiKey = process.env.ARKESEL_API_KEY;
  const sender = process.env.ARKESEL_SENDER_ID;
  const phone = typeof user.phone === "string" && /^\+233\d{9}$/.test(user.phone)
    ? user.phone
    : typeof profile?.phone === "string" && /^\+233\d{9}$/.test(profile.phone) ? profile.phone : "";
  if (!apiKey || !sender || !phone) {
    await events.updateOne({ _id: reference, status: "sending" }, {
      $set: { status: "failed", failureReason: !apiKey || !sender ? "sms_not_configured" : "phone_missing_or_invalid", updatedAt: new Date() }
    });
    return { notified: true, sms: "not_sent" as const };
  }

  try {
    const name = typeof user.firstName === "string" && user.firstName.trim()
      ? user.firstName.trim().split(/\s+/)[0].slice(0, 50) : "there";
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender,
        message: "Hello " + name + ", your Kejetia Online Mall vendor subscription payment of GH₵" + amount + " has been verified. Your " + planLabel + " access is updated. Thank you.",
        recipients: [phone]
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store"
    });
    const data: unknown = await response.json().catch(() => null);
    const status = data && typeof data === "object" ? (data as { status?: unknown }).status : null;
    if (!response.ok || status !== "success") throw new Error("ARKESEL_PROVIDER_REJECTED");
    await events.updateOne({ _id: reference, status: "sending" }, {
      $set: { status: "sent", smsSentAt: new Date(), updatedAt: new Date() },
      $unset: { failureReason: "" }
    });
    return { notified: true, sms: "sent" as const };
  } catch {
    await events.updateOne({ _id: reference, status: "sending" }, {
      $set: { status: "failed", failureReason: "provider_error", updatedAt: new Date() }
    });
    return { notified: true, sms: "failed" as const };
  }
}
