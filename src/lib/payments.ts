import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { ensureSellerPayoutAccounting } from "@/lib/seller-payout-accounting";
import { createOrderNotification } from "@/lib/order-notifications";
import { sameObjectId } from "./object-id-equality.mjs";

export function makeReference(prefix: string, id: ObjectId) {
  return `${prefix}-${id.toString()}-${randomBytes(5).toString("hex")}`;
}

export const DEFAULT_PLATFORM_FEE_BPS = 370; // 3.7% uniform seller commission on new orders, deducted from seller merchandise proceeds only.

export function calculateStandardShippingFee(totalItems: number) {
  if (!Number.isFinite(totalItems) || totalItems <= 0) return 0;
  if (totalItems <= 3) return 20;
  if (totalItems <= 5) return 30;
  if (totalItems <= 14) return 50;
  if (totalItems <= 29) return 100;
  return 200;
}

export function calculatePlatformFee(subtotal: number, feeBps = DEFAULT_PLATFORM_FEE_BPS) {
  return Math.round(Math.max(0, subtotal) * Math.max(0, Math.min(10000, Math.round(feeBps))) / 10000 * 100) / 100;
}

type CommissionItem = { unitPrice: number; quantity: number; platformFeeBps?: number };
export function calculateOrderPlatformFee(items: CommissionItem[], fallbackFeeBps = DEFAULT_PLATFORM_FEE_BPS) {
  // Prefer each line's immutable snapshot. For legacy orders without line-level
  // snapshots, use the order-level snapshot supplied by the caller; only truly
  // unsnapshotted new data falls back to today's default.
  const savedFallback = fallbackFeeBps == null ? DEFAULT_PLATFORM_FEE_BPS : Number(fallbackFeeBps);
  const defaultRate = Number.isSafeInteger(savedFallback) && savedFallback >= 0 && savedFallback <= 10000
    ? savedFallback
    : DEFAULT_PLATFORM_FEE_BPS;
  return Math.round(items.reduce((sum, item) => {
    const savedRate = item.platformFeeBps == null ? Number.NaN : Number(item.platformFeeBps);
    const feeBps = Number.isSafeInteger(savedRate) && savedRate >= 0 && savedRate <= 10000
      ? savedRate
      : defaultRate;
    return sum + calculatePlatformFee(
      Math.max(0, Number(item.unitPrice) || 0) * Math.max(0, Number(item.quantity) || 0),
      feeBps
    );
  }, 0) * 100) / 100;
}

export function calculateOrderPayableTotal(order: {
  subtotal: number;
  shippingFee?: number;
  deliveryFee?: number;
  tax?: number;
  discount?: number;
}) {
  const subtotal = Number(order.subtotal);
  const shippingFee = Number(order.shippingFee || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const tax = Number(order.tax || 0);
  const discount = Number(order.discount || 0);
  if (![subtotal, shippingFee, deliveryFee, tax, discount].every(Number.isFinite) ||
      subtotal < 0 || shippingFee < 0 || deliveryFee < 0 || tax < 0 || discount < 0 || discount > subtotal + shippingFee + deliveryFee + tax) {
    throw new Error("INVALID_ORDER_TOTAL");
  }
  return Math.round((subtotal + shippingFee + deliveryFee + tax - discount) * 100) / 100;
}

export function amountToSubunit(amount: number) {
  return Math.round(amount * 100);
}

function safeEqual(a: string | null, b: string | null) {
  if (!a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyPaystackSignature(rawBody: string, signature: string | null) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const hash = createHmac("sha512", secret).update(rawBody).digest("hex");
  return safeEqual(hash, signature);
}


export type PaymentProvider = "paystack" | "flutterwave";

export function verifyFlutterwaveSignature(signature: string | null) {
  const secretHash = process.env.FLUTTERWAVE_SECRET_HASH;
  return Boolean(secretHash && signature && safeEqual(secretHash, signature));
}

export async function markOrderPaid(
  db: Db,
  orderId: ObjectId,
  provider: PaymentProvider,
  reference: string,
  providerTransactionId: string | null,
  amount: number,
  currency: string
) {
  const order = await db.collection("orders").findOne({ _id: orderId });
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.status !== "pending_payment" &&
      !(order.status === "paid" && order.payment?.status === "paid" && order.payment?.provider === provider && order.payment?.reference === reference)) {
    throw new Error("ORDER_NOT_PAYABLE");
  }
  if (order.payment?.provider && order.payment.provider !== provider) throw new Error("PAYMENT_PROVIDER_NOT_ALLOWED");
  if (order.payment?.reference && order.payment.reference !== reference) throw new Error("PAYMENT_REFERENCE_MISMATCH");
  if (Number(order.total) !== Number(amount) || String(order.currency).toUpperCase() !== currency.toUpperCase()) {
    throw new Error("PAYMENT_MISMATCH");
  }

  const subtotal = Math.round(Number(order.subtotal) * 100) / 100;
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  // Keep the order-level snapshot in the ledger too. Legacy orders may have an
  // order-level rate but no line-level rates; preserve that rate during payment
  // verification and allocation rather than applying the new default retroactively.
  const savedOrderFeeBps = order.platformFeeBps == null ? Number.NaN : Number(order.platformFeeBps);
  const platformFeeBps = Number.isSafeInteger(savedOrderFeeBps) && savedOrderFeeBps >= 0 && savedOrderFeeBps <= 10000
    ? savedOrderFeeBps
    : DEFAULT_PLATFORM_FEE_BPS;
  const platformFee = calculateOrderPlatformFee(orderItems, platformFeeBps);
  const shippingFee = Math.round(Number(order.shippingFee || 0) * 100) / 100;
  const deliveryFee = Math.round(Number(order.deliveryFee || 0) * 100) / 100;
  const tax = Math.round(Number(order.tax || 0) * 100) / 100;
  const discount = Math.round(Number(order.discount || 0) * 100) / 100;
  const total = calculateOrderPayableTotal({ subtotal, shippingFee, deliveryFee, tax, discount });
  if (!Number.isFinite(subtotal) || subtotal < 0 || Math.round(Number(order.total) * 100) / 100 !== total ||
      Math.round(Number(order.platformFee) * 100) / 100 !== platformFee) throw new Error("PAYMENT_MISMATCH");

  const sellerTotals = new Map<string, { sellerId: string; sellerName: string; gross: number }>();
  for (const item of (Array.isArray(order.items) ? order.items : [])) {
    const sellerId = String(item.sellerId || "unknown");
    const existing = sellerTotals.get(sellerId) || { sellerId, sellerName: String(item.sellerName || "Seller"), gross: 0 };
    existing.gross += Number(item.unitPrice || 0) * Number(item.quantity || 0);
    sellerTotals.set(sellerId, existing);
  }
  const itemAllocations = (Array.isArray(order.items) ? order.items : []).map((item, index) => {
    const sellerId = String(item.sellerId || "unknown");
    const gross = Math.round((Number(item.unitPrice || 0) * Number(item.quantity || 0)) * 100) / 100;
    const commission = calculateOrderPlatformFee([item], platformFeeBps);
    const productId = item.productId?.toString?.() || String(item.productId || "");
    // Deterministic, order-line-specific ID: repeated product lines must remain distinct,
    // and payment retries must reconstruct the same IDs for ledger repair.
    const itemId = createHash("sha256").update(`${orderId.toString()}:${index}:${productId}`).digest("hex").slice(0, 24);
    return {
      itemId,
      productId,
      productName: String(item.name || "Product"),
      sellerId,
      sellerName: String(item.sellerName || "Seller"),
      quantity: Number(item.quantity || 0),
      grossMerchandise: gross,
      commission,
      sellerNet: Math.round((gross - commission) * 100) / 100,
      deliveryStatus: "awaiting_delivery",
      payoutStatus: "held_pending_delivery_confirmation"
    };
  });
  if (itemAllocations.some((item) => !item.itemId || !Number.isFinite(item.grossMerchandise) || item.grossMerchandise < 0)) {
    throw new Error("PAYMENT_MISMATCH");
  }
  const sellerSplits = Array.from(sellerTotals.values()).map((seller) => {
    const gross = Math.round(seller.gross * 100) / 100;
    const sellerItems = (Array.isArray(order.items) ? order.items : []).filter((item) => String(item.sellerId || "unknown") === seller.sellerId);
    const fee = calculateOrderPlatformFee(sellerItems, platformFeeBps);
    return {
      ...seller,
      gross,
      platformFee: fee,
      sellerNet: Math.round((gross - fee) * 100) / 100,
      itemAllocations: itemAllocations.filter((item) => item.sellerId === seller.sellerId).map((item) => ({ ...item }))
    };
  });
  const splitFee = Math.round(sellerSplits.reduce((sum, seller) => sum + seller.platformFee, 0) * 100) / 100;
  const sellerNet = Math.round(sellerSplits.reduce((sum, seller) => sum + seller.sellerNet, 0) * 100) / 100;
  // Record explicit destinations for controlled settlement. The buyer payment remains
  // unchanged: merchandise + shipping + delivery + tax - discount. Seller proceeds
  // are held until delivery confirmation/timeout and dispute checks release them.
  const platformAllocation = Math.round((shippingFee + deliveryFee + splitFee) * 100) / 100;
  const taxAccountReference = process.env.TAX_ACCOUNT_REFERENCE?.trim() || null;
  const allocations = {
    currency: String(order.currency || "GHS").toUpperCase(),
    seller: { grossMerchandise: subtotal, commission: splitFee, netPayable: sellerNet, status: "held_pending_delivery_confirmation" },
    items: itemAllocations,
    platform: { shippingFee, deliveryFee, commission: splitFee, total: platformAllocation, status: "allocated_pending_settlement" },
    tax: { amount: tax, destinationConfigured: Boolean(taxAccountReference), destinationReference: taxAccountReference, status: tax === 0 ? "no_tax_recorded" : taxAccountReference ? "allocated_pending_remittance" : "destination_configuration_required" },
    discount,
    buyerPayable: total
  };

  const result = await db.collection("orders").updateOne(
    { _id: orderId, status: "pending_payment", "payment.status": { $ne: "paid" }, "payment.provider": provider, "payment.reference": reference },
    { $set: {
      status: "paid",
      "payment.status": "paid",
      "payment.provider": provider,
      "payment.reference": reference,
      "payment.transactionId": providerTransactionId,
      "payment.paidAt": new Date(),
      "financial.platformFee": splitFee,
      "financial.sellerCommission": splitFee,
      "financial.platformFeeBps": platformFeeBps,
      "financial.platformShippingFee": shippingFee,
      "financial.platformDeliveryFee": deliveryFee,
      "financial.sellerNet": sellerNet,
      "financial.sellerSplits": sellerSplits,
      "financial.itemAllocations": itemAllocations,
      "financial.allocations": allocations,
      "financial.sellerPayoutStatus": "held_pending_delivery_confirmation",
      "financial.taxRemittanceStatus": allocations.tax.status,
      // Explicitly mark ledger reconciliation as pending until the ledger upsert succeeds.
      "financial.ledgerStatus": "pending",
      updatedAt: new Date()
    } }
  );

  if (result.modifiedCount !== 1) {
    // Another verified request may have marked this same order paid after our
    // initial read. Re-read the current state before treating the race as a
    // payment conflict; the same reference can safely continue ledger repair.
    const latestOrder = await db.collection("orders").findOne({ _id: orderId });
    if (
      !latestOrder ||
      latestOrder.status !== "paid" ||
      latestOrder.payment?.status !== "paid" ||
      latestOrder.payment?.provider !== provider ||
      latestOrder.payment?.reference !== reference
    ) {
      throw new Error("ORDER_NOT_PAYABLE");
    }
  }

  // Keep one sale ledger row per order. Upsert on every verified payment call so a
  // retry can repair a ledger write that failed after the order was marked paid.
  const ledger = db.collection("financial_ledger");
  await ledger.createIndex({ orderId: 1, type: 1 }, { unique: true, name: "uniq_order_type_ledger" });
  const expectedLedgerEntry = {
    orderId, type: "sale", provider, reference, gross: total, merchandiseSubtotal: subtotal,
    shippingFee, platformShippingFee: shippingFee, deliveryFee, tax, discount,
    platformFee: splitFee, sellerCommission: splitFee, platformFeeBps, platformFeeRate: platformFeeBps / 100,
    sellerNet, sellerSplits, itemAllocations, allocations,
    sellerPayoutStatus: "held_pending_delivery_confirmation",
    taxRemittanceStatus: allocations.tax.status,
    currency: order.currency
  };

  await ledger.updateOne(
    { orderId, type: "sale" },
    { $setOnInsert: { ...expectedLedgerEntry, createdAt: new Date() } },
    { upsert: true }
  );

  // An existing sale row is not proof that its amounts and allocations are correct.
  // Verify the persisted row against the verified payment's authoritative calculations
  // before marking reconciliation complete. Mismatches remain pending for manual review.
  const persistedLedgerEntry = await ledger.findOne({ orderId, type: "sale" });
  if (persistedLedgerEntry === null) {
    throw new Error("LEDGER_RECONCILIATION_MISMATCH");
  }

  const persistedLedgerRecord: Record<string, unknown> = persistedLedgerEntry;
  let ledgerFieldsMatch = true;
  for (const [field, expectedValue] of Object.entries(expectedLedgerEntry)) {
    const persistedValue = persistedLedgerRecord[field];
    if (field === "orderId" && expectedValue instanceof ObjectId && persistedValue instanceof ObjectId) {
      if (!sameObjectId(persistedValue, expectedValue)) {
        ledgerFieldsMatch = false;
        break;
      }
    } else if (expectedValue && typeof expectedValue === "object") {
      if (JSON.stringify(persistedValue) !== JSON.stringify(expectedValue)) {
        ledgerFieldsMatch = false;
        break;
      }
    } else if (persistedValue !== expectedValue) {
      ledgerFieldsMatch = false;
      break;
    }
  }

  if (!ledgerFieldsMatch) {
    throw new Error("LEDGER_RECONCILIATION_MISMATCH");
  }

  // Reconcile the verified seller shares as held accounting entitlements only.
  // No transfers are initiated here; retries repair partial writes idempotently.
  await ensureSellerPayoutAccounting(
    db,
    orderId,
    sellerSplits,
    String(order.currency || currency).toUpperCase()
  );

  // Only mark the order's ledger as recorded after the idempotent ledger write succeeds
  // and the persisted entry matches the verified payment calculations.
  // If either index creation or the upsert throws, the paid order remains flagged pending
  // and a later verification/webhook retry can safely run this repair path again.
 
  await db.collection("orders").updateOne(
    { _id: orderId, status: "paid", "payment.status": "paid", "payment.provider": provider, "payment.reference": reference },
    { $set: { "financial.ledgerStatus": "recorded", "financial.ledgerRecordedAt": new Date(), updatedAt: new Date() } }
  );

  {
    // Run post-payment actions after every successful ledger reconciliation, not only
    // on the request that first changed the order to paid. Notification keys are
    // idempotent, and the cart timestamp guard prevents removing items added later.
    // This lets a retry repair actions that failed after payment was recorded.
    const orderIdText = orderId.toString();
    await createOrderNotification(db, {
      recipientId: order.buyerId,
      orderId: orderIdText,
      event: "payment_verified",
      title: "Payment confirmed",
      message: `Your payment for order ${orderIdText} has been verified. Your seller allocations remain held until delivery confirmation and controlled settlement.`,
      metadata: { paymentProvider: provider, currency: String(order.currency || "GHS").toUpperCase(), amount: total }
    });
    const sellerRecipients = new Map<string, { sellerId: string; sellerName: string }>();
    for (const item of (Array.isArray(order.items) ? order.items : [])) {
      const sellerId = String(item.sellerId || "");
      if (sellerId && sellerId !== "unknown") sellerRecipients.set(sellerId, { sellerId, sellerName: String(item.sellerName || "Seller") });
    }
    for (const seller of sellerRecipients.values()) {
      if (!ObjectId.isValid(seller.sellerId)) continue;
      await createOrderNotification(db, {
        recipientId: new ObjectId(seller.sellerId),
        orderId: orderIdText,
        event: `payment_verified_seller_${seller.sellerId}`,
        title: "Paid order received",
        message: `Order ${orderIdText} includes your products. Payment is verified; your allocation remains held pending delivery confirmation.`,
        metadata: { sellerId: seller.sellerId, sellerName: seller.sellerName, currency: String(order.currency || "GHS").toUpperCase() }
      });
    }
    // Clear purchased lines only when the cart has not changed since order creation.
    // If the buyer edited the cart during checkout, preserve it rather than deleting
    // newly added or updated items that happen to use the same product IDs.
    const productIds = (Array.isArray(order.items) ? order.items : []).map((item) => item.productId).filter(Boolean);
    if (productIds.length && order.buyerId && order.createdAt instanceof Date) {
      await db.collection<{
        userId: unknown;
        items: Array<{ productId: unknown }>;
        updatedAt?: Date;
      }>("carts").updateOne(
        {
          userId: order.buyerId,
          $or: [
            { updatedAt: { $lte: order.createdAt } },
            { updatedAt: { $exists: false } }
          ]
        },
        {
          $pull: { items: { productId: { $in: productIds } } },
          $set: { updatedAt: new Date() }
        }
      );
    }
  }
  return { alreadyPaid: result.modifiedCount === 0, platformFee: splitFee, sellerNet, sellerSplits };
}
