import type { Db, ObjectId } from "mongodb";

export type SellerPayoutStatus =
  | "held"
  | "eligible"
  | "processing"
  | "paid"
  | "disputed"
  | "failed"
  | "blocked"
  | "adjusted";

export type SellerPayoutSplit = {
  sellerId: string;
  sellerName: string;
  gross: number;
  platformFee: number;
  sellerNet: number;
};

export type SellerPayoutRecord = SellerPayoutSplit & {
  orderId: ObjectId;
  currency: string;
  status: SellerPayoutStatus;
  blockedReason?: string;
  paidAmount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type SellerPayoutEvent = {
  eventKey: string;
  eventType: "entitlement_recorded";
  orderId: ObjectId;
  sellerId: string;
  currency: string;
  grossAmount: number;
  platformFee: number;
  sellerNet: number;
  payoutStatus: SellerPayoutStatus;
  occurredAt: Date;
};

function money(value: number) {
  return Math.round(value * 100) / 100;
}

export function sellerPayoutEventKey(orderId: ObjectId | string, sellerId: string) {
  return `entitlement-recorded:${String(orderId)}:${sellerId}`;
}

export function buildSellerPayoutRecord(
  orderId: ObjectId,
  split: SellerPayoutSplit,
  currency: string,
  now = new Date()
): SellerPayoutRecord {
  const sellerId = String(split.sellerId || "").trim() || "unknown";
  const gross = money(Number(split.gross));
  const platformFee = money(Number(split.platformFee));
  const sellerNet = money(Number(split.sellerNet));
  if (![gross, platformFee, sellerNet].every(Number.isFinite) ||
      gross < 0 || platformFee < 0 || sellerNet < 0 ||
      money(gross - platformFee) !== sellerNet) {
    throw new Error("INVALID_SELLER_PAYOUT_SPLIT");
  }

  const missingSeller = sellerId === "unknown";
  return {
    orderId,
    sellerId,
    sellerName: String(split.sellerName || "Seller"),
    gross,
    platformFee,
    sellerNet,
    currency: String(currency || "GHS").toUpperCase(),
    status: missingSeller ? "blocked" : "held",
    ...(missingSeller ? { blockedReason: "seller_id_missing" } : {}),
    paidAmount: 0,
    createdAt: now,
    updatedAt: now
  };
}

/**
 * Establishes accounting entitlements only. This does not initiate, schedule,
 * or mark any external transfer as paid.
 *
 * Unique keys plus $setOnInsert make payment-webhook retries idempotent. The
 * immutable amount check detects any later mismatch instead of silently
 * rewriting an existing payout record.
 */
export async function ensureSellerPayoutAccounting(
  db: Db,
  orderId: ObjectId,
  sellerSplits: SellerPayoutSplit[],
  currency: string,
  now = new Date()
) {
  const payouts = db.collection<SellerPayoutRecord>("seller_payouts");
  const events = db.collection<SellerPayoutEvent>("seller_payout_events");

  // Validate every split before the first write. The database key is one
  // payout per seller per order, so duplicate seller IDs must be rejected
  // rather than silently collapsed. A single missing identity is retained as
  // a blocked "unknown" record; multiple missing identities are ambiguous.
  const expectedSplits = sellerSplits.map((split) =>
    buildSellerPayoutRecord(orderId, split, currency, now)
  );
  const seenSellerIds = new Set<string>();
  for (const expected of expectedSplits) {
    if (seenSellerIds.has(expected.sellerId)) {
      throw new Error("DUPLICATE_SELLER_ID_IN_PAYOUT_SPLITS");
    }
    seenSellerIds.add(expected.sellerId);
  }

  await Promise.all([
    payouts.createIndex({ orderId: 1, sellerId: 1 }, {
      unique: true,
      name: "uniq_order_seller_payout"
    }),
    events.createIndex({ eventKey: 1 }, {
      unique: true,
      name: "uniq_seller_payout_event_key"
    }),
    events.createIndex({ orderId: 1, sellerId: 1, occurredAt: 1 }, {
      name: "seller_payout_event_history"
    })
  ]);

  for (const expected of expectedSplits) {
    await payouts.updateOne(
      { orderId, sellerId: expected.sellerId },
      { $setOnInsert: expected },
      { upsert: true }
    );

    const saved = await payouts.findOne({ orderId, sellerId: expected.sellerId });
    if (!saved) throw new Error("SELLER_PAYOUT_RECORD_MISSING");
    if (saved.currency !== expected.currency ||
        money(Number(saved.gross)) !== expected.gross ||
        money(Number(saved.platformFee)) !== expected.platformFee ||
        money(Number(saved.sellerNet)) !== expected.sellerNet) {
      throw new Error("SELLER_PAYOUT_RECONCILIATION_MISMATCH");
    }

    const event: SellerPayoutEvent = {
      eventKey: sellerPayoutEventKey(orderId, expected.sellerId),
      eventType: "entitlement_recorded",
      orderId,
      sellerId: expected.sellerId,
      currency: expected.currency,
      grossAmount: expected.gross,
      platformFee: expected.platformFee,
      sellerNet: expected.sellerNet,
      payoutStatus: expected.status,
      occurredAt: now
    };
    await events.updateOne(
      { eventKey: event.eventKey },
      { $setOnInsert: event },
      { upsert: true }
    );
  }

  const records = await payouts.find({ orderId }).toArray();
  const expectedBySeller = new Map(expectedSplits.map((expected) => [
    expected.sellerId,
    {
      gross: expected.gross,
      platformFee: expected.platformFee,
      sellerNet: expected.sellerNet,
      currency: expected.currency
    }
  ]));

  // Reconcile only this order. Existing payout statuses are deliberately
  // preserved; this function cannot release or execute a payout.
  if (records.length !== expectedBySeller.size) {
    throw new Error("SELLER_PAYOUT_RECONCILIATION_COUNT_MISMATCH");
  }
  for (const record of records) {
    const expected = expectedBySeller.get(record.sellerId);
    if (!expected || record.currency !== expected.currency ||
        money(Number(record.gross)) !== expected.gross ||
        money(Number(record.platformFee)) !== expected.platformFee ||
        money(Number(record.sellerNet)) !== expected.sellerNet) {
      throw new Error("SELLER_PAYOUT_RECONCILIATION_MISMATCH");
    }
  }

  return { records: records.length, reconciled: true as const };
}
