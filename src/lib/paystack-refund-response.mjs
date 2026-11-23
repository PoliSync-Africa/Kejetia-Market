const VERIFIED_REFUND_STATUSES = new Set([
  "pending",
  "processing",
  "needs-attention",
  "processed",
  "done",
  "failed"
]);

/**
 * Verify that a successful Paystack refund response identifies the exact
 * refund reservation, amount, currency, status, and original transaction.
 * A null result means the caller must treat the provider response as uncertain.
 */
export function verifyPaystackRefundResponse(payload, expected) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  if (payload.status !== true) return null;

  const data = payload.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;

  const status = typeof data.status === "string" ? data.status.trim().toLowerCase() : "";
  const amount = Number(data.amount);
  const currency = typeof data.currency === "string" ? data.currency.trim().toUpperCase() : "";
  const reference = typeof data.reference === "string" ? data.reference : "";
  const transaction = data.transaction;
  let transactionReference = "";

  if (typeof transaction === "string") {
    transactionReference = transaction;
  } else if (transaction && typeof transaction === "object" && !Array.isArray(transaction)) {
    transactionReference = typeof transaction.reference === "string" ? transaction.reference : "";
  }

  if (
    typeof expected?.reference !== "string" || !expected.reference ||
    !Number.isSafeInteger(expected.amountSubunit) || expected.amountSubunit <= 0 ||
    typeof expected.currency !== "string" || !expected.currency.trim() ||
    typeof expected.transactionReference !== "string" || !expected.transactionReference ||
    !VERIFIED_REFUND_STATUSES.has(status) ||
    reference !== expected.reference ||
    !Number.isSafeInteger(amount) || amount <= 0 || amount !== expected.amountSubunit ||
    currency !== expected.currency.trim().toUpperCase() ||
    transactionReference !== expected.transactionReference
  ) {
    return null;
  }

  return {
    // Paystack may report the terminal success state as "done" on the
    // immediate response. Normalize it to the canonical accounting state.
    status: status === "done" ? "processed" : status,
    id: data.id == null ? null : String(data.id),
    message: typeof payload.message === "string" && payload.message.trim()
      ? payload.message.trim().slice(0, 300)
      : "Refund accepted by Paystack"
  };
}
