import type { ClientSession, Db, ObjectId } from "mongodb";

export type SellerPayoutStatus =
  | "held"
  | "held_pending_delivery_confirmation"
  | "held_pending_manual_review"
  | "eligible"
  | "eligible_pending_settlement"
  | "processing"
  | "paid"
  | "disputed"
  | "released"
  | "transferred"
  | "cancelled"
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
  payoutEligibleAt?: Date;
  paidAmount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type SellerPayoutEvent = {
  eventKey: string;
  eventType: "entitlement_recorded" | "eligibility_recorded" | "reversal_hold_recorded";
  source?: "buyer_confirmation" | "timeout_fallback" | "paystack_reversal_webhook";
  previousPayoutStatus?: SellerPayoutStatus;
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

const PAYOUT_ELIGIBLE_STATES = new Set([
  "eligible_pending_settlement",
  "released",
  "transferred"
]);

export type DeliveryPayoutAllocation = {
  itemId?: unknown;
  sellerId?: unknown;
  payoutStatus?: unknown;
};

/**
 * Returns sellers whose every allocation will be eligible after the selected
 * delivery confirmations commit. One seller with any still-held, cancelled,
 * ambiguous, or otherwise non-eligible item stays held as a whole.
 */
export function getFullyEligibleSellerIdsAfterConfirmation(
  allocations: DeliveryPayoutAllocation[],
  transitioningItemIds: Iterable<string>
) {
  const transitioning = new Set(
    Array.from(transitioningItemIds, (value) => String(value).trim().toLowerCase()).filter(Boolean)
  );
  const bySeller = new Map<string, DeliveryPayoutAllocation[]>();
  for (const allocation of allocations) {
    const sellerId = String(allocation.sellerId || "").trim();
    if (!sellerId || sellerId === "unknown") continue;
    const rows = bySeller.get(sellerId) || [];
    rows.push(allocation);
    bySeller.set(sellerId, rows);
  }

  return Array.from(bySeller.entries())
    .filter(([, rows]) => rows.length > 0 && rows.every((allocation) => {
      const itemId = String(allocation.itemId || "").trim().toLowerCase();
      const movesToEligible =
        Boolean(itemId && transitioning.has(itemId)) &&
        String(allocation.payoutStatus || "") === "held_pending_delivery_confirmation";
      const effectiveStatus = movesToEligible
        ? "eligible_pending_settlement"
        : String(allocation.payoutStatus || "");
      return PAYOUT_ELIGIBLE_STATES.has(effectiveStatus);
    }))
    .map(([sellerId]) => sellerId)
    .sort();
}

/**
 * Synchronize accounting eligibility only after a buyer confirmation or timeout
 * fallback has updated the corresponding order allocations in the same MongoDB
 * transaction. This never initiates a transfer. Existing terminal or disputed
 * states are not overwritten, and a missing record is ignored for legacy orders.
 */
export async function markSellerPayoutsEligibleForSettlement(
  db: Db,
  orderId: ObjectId,
  sellerIds: string[],
  now = new Date(),
  session?: ClientSession,
  source: "buyer_confirmation" | "timeout_fallback" = "buyer_confirmation"
) {
  const payouts = db.collection<SellerPayoutRecord>("seller_payouts");
  const events = db.collection<SellerPayoutEvent>("seller_payout_events");
  let transitioned = 0;
  const uniqueSellerIds = [...new Set(sellerIds.map((sellerId) => String(sellerId || "").trim()))]
    .filter((sellerId) => sellerId && sellerId !== "unknown");

  for (const sellerId of uniqueSellerIds) {
    const options = session ? { session } : {};
    let update = await payouts.updateOne(
      { orderId, sellerId, status: "held_pending_delivery_confirmation" },
      { $set: { status: "eligible_pending_settlement", payoutEligibleAt: now, updatedAt: now } },
      options
    );
    if (update.modifiedCount !== 1) {
      // Compatibility for records created during the brief initial rollout.
      update = await payouts.updateOne(
        { orderId, sellerId, status: "held" },
        { $set: { status: "eligible_pending_settlement", payoutEligibleAt: now, updatedAt: now } },
        options
      );
    }
    if (update.modifiedCount === 1) transitioned += 1;

    const saved = await payouts.findOne({ orderId, sellerId }, options);
    if (!saved || saved.status !== "eligible_pending_settlement") continue;

    // One event per seller/order preserves a compact, idempotent audit trail.
    // A retry can repair a missing event without emitting duplicate history.
    const eventKey = `eligibility-recorded:${String(orderId)}:${sellerId}`;
    const event: SellerPayoutEvent = {
      eventKey,
      eventType: "eligibility_recorded",
      source,
      orderId,
      sellerId,
      currency: saved.currency,
      grossAmount: saved.gross,
      platformFee: saved.platformFee,
      sellerNet: saved.sellerNet,
      payoutStatus: "eligible_pending_settlement",
      occurredAt: now
    };
    await events.updateOne(
      { eventKey },
      { $setOnInsert: event },
      { upsert: true, ...(session ? { session } : {}) }
    );
  }

  return { transitioned, reconciled: true as const };
}

/**
 * A verified Paystack reversal must invalidate any not-yet-transferred
 * entitlement in the accounting ledger within the same transaction as the
 * order/financial-ledger hold. Held, eligible, and in-flight states move to
 * manual review. Already paid/released/transferred states preserve their
 * terminal history but still receive an idempotent reversal audit event.
 */
export async function holdSellerPayoutsForManualReview(
  db: Db,
  orderId: ObjectId,
  now = new Date(),
  session?: ClientSession
) {
  const payouts = db.collection<SellerPayoutRecord>("seller_payouts");
  const events = db.collection<SellerPayoutEvent>("seller_payout_events");
  const options = session ? { session } : {};
  const records = await payouts.find({ orderId }, options).toArray();
  let heldCount = 0;
  let auditedCount = 0;

  const reversibleEntitlementStatuses = new Set<SellerPayoutStatus>([
    "held",
    "held_pending_delivery_confirmation",
    "eligible",
    "eligible_pending_settlement",
    "processing"
  ]);

  for (const record of records) {
    const previousStatus = record.status;
    if (reversibleEntitlementStatuses.has(previousStatus)) {
      const update = await payouts.updateOne(
        { orderId, sellerId: record.sellerId, status: previousStatus },
        {
          $set: {
            status: "held_pending_manual_review",
            blockedReason: "verified_payment_reversal",
            updatedAt: now
          },
          $unset: { payoutEligibleAt: "" }
        },
        options
      );
      if (update.modifiedCount === 1) heldCount += 1;
    }

    const saved = await payouts.findOne({ orderId, sellerId: record.sellerId }, options);
    if (!saved) continue;

    const eventKey = `reversal-hold-recorded:${String(orderId)}:${saved.sellerId}`;
    const event: SellerPayoutEvent = {
      eventKey,
      eventType: "reversal_hold_recorded",
      source: "paystack_reversal_webhook",
      orderId,
      sellerId: saved.sellerId,
      currency: saved.currency,
      grossAmount: saved.gross,
      platformFee: saved.platformFee,
      sellerNet: saved.sellerNet,
      payoutStatus: saved.status,
      previousPayoutStatus: previousStatus,
      occurredAt: now
    };
    const eventResult = await events.updateOne(
      { eventKey },
      { $setOnInsert: event },
      { upsert: true, ...(session ? { session } : {}) }
    );
    if (eventResult.upsertedCount === 1) auditedCount += 1;
  }

  return { heldCount, auditedCount };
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
    status: missingSeller ? "blocked" : "held_pending_delivery_confirmation",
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
