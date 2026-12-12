import type { Db } from "mongodb";
import { ObjectId } from "mongodb";

export type AdvertisingPaymentLedgerInput = {
  campaignId: ObjectId;
  advertiserUserId: unknown;
  provider: "paystack";
  reference: string;
  transactionId: string;
  amountSubunit: number;
  currency: string;
  verifiedAt?: Date;
};

/**
 * Persist a provider-verified advertising payment as an append-only ledger event.
 * Retries are idempotent; a reference or transaction ID reused with conflicting
 * financial details fails closed instead of overwriting the original record.
 */
export async function recordAdvertisingPaymentLedger(
  db: Db,
  input: AdvertisingPaymentLedgerInput
) {
  const currency = input.currency.toUpperCase();
  if (
    !(input.campaignId instanceof ObjectId) ||
    !String(input.advertiserUserId ?? "").trim() ||
    !input.reference.trim() ||
    !input.transactionId.trim() ||
    !Number.isSafeInteger(input.amountSubunit) ||
    input.amountSubunit <= 0 ||
    !/^[A-Z]{3}$/.test(currency)
  ) {
    throw new Error("INVALID_ADVERTISING_PAYMENT_LEDGER_ENTRY");
  }

  const ledger = db.collection("advertising_billing_ledger");
  await ledger.createIndex(
    { provider: 1, reference: 1 },
    { unique: true, name: "uniq_ad_billing_provider_reference" }
  );
  await ledger.createIndex(
    { provider: 1, transactionId: 1 },
    { unique: true, name: "uniq_ad_billing_provider_transaction" }
  );

  const verifiedAt = input.verifiedAt ?? new Date();
  const entry = {
    provider: input.provider,
    reference: input.reference,
    transactionId: input.transactionId,
    campaignId: input.campaignId,
    advertiserUserId: input.advertiserUserId,
    amountSubunit: input.amountSubunit,
    currency,
    type: "campaign_payment_verified",
    status: "verified",
    verifiedAt,
    createdAt: verifiedAt
  };

  try {
    await ledger.updateOne(
      { provider: input.provider, reference: input.reference },
      { $setOnInsert: entry },
      { upsert: true }
    );
  } catch (error) {
    // Concurrent writers can race on either unique index. Only duplicate-key
    // errors are potentially idempotent; other database errors must still fail.
    const isDuplicateKeyError =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000;

    if (!isDuplicateKeyError) throw error;
    // Re-read below and accept only if the existing record matches all payment
    // fields. Duplicate transaction IDs on another reference remain conflicts.
  }

  const persisted = await ledger.findOne({
    provider: input.provider,
    reference: input.reference
  });
  if (
    !persisted ||
    persisted.transactionId !== entry.transactionId ||
    String(persisted.campaignId) !== entry.campaignId.toString() ||
    String(persisted.advertiserUserId) !== String(entry.advertiserUserId) ||
    persisted.amountSubunit !== entry.amountSubunit ||
    String(persisted.currency).toUpperCase() !== entry.currency ||
    persisted.type !== entry.type ||
    persisted.status !== entry.status
  ) {
    throw new Error("ADVERTISING_PAYMENT_LEDGER_CONFLICT");
  }

  return persisted;
}
