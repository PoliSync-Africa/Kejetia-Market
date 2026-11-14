type PaystackRefundStatus = "pending" | "processing" | "needs_attention" | "processed" | "failed";

type PaystackRefundRecord = {
  id?: string | number;
  reference?: string;
  amount?: number | string;
  currency?: string;
  status?: string;
  transaction?: string | number | { id?: string | number; reference?: string };
};

type PaystackRefundEnvelope = {
  status?: boolean;
  message?: string;
  data?: PaystackRefundRecord | PaystackRefundRecord[] | null;
};

export type PaystackRefundRequest = {
  reference: string;
  transactionReference: string;
  transactionId: string;
  amountSubunit: number;
  currency: "GHS";
  customerNote: string;
  merchantNote: string;
};

export type PaystackRefundResult = {
  reference: string;
  providerRefundId: string | null;
  amountSubunit: number;
  currency: "GHS";
  status: PaystackRefundStatus;
  reusedExisting: boolean;
};

function normalizeStatus(value: unknown): PaystackRefundStatus {
  const status = String(value || "").toLowerCase().replaceAll("-", "_");
  if (status === "pending" || status === "processing" || status === "processed" || status === "failed" || status === "needs_attention") return status;
  throw new Error("PAYSTACK_REFUND_STATUS_INVALID");
}

function extractRecords(payload: PaystackRefundEnvelope): PaystackRefundRecord[] {
  if (Array.isArray(payload.data)) return payload.data;
  if (payload.data && typeof payload.data === "object") return [payload.data];
  return [];
}

function matchesExpectedRefund(record: PaystackRefundRecord, request: PaystackRefundRequest) {
  if (record.reference !== request.reference) return false;
  if (!Number.isSafeInteger(Number(record.amount)) || Number(record.amount) !== request.amountSubunit) return false;
  if (String(record.currency || "").toUpperCase() !== request.currency) return false;
  const transaction = record.transaction;
  if (transaction !== undefined && transaction !== null) {
    const transactionId = typeof transaction === "object"
      ? String(transaction.id ?? transaction.reference ?? "")
      : String(transaction);
    if (transactionId && transactionId !== request.transactionId && transactionId !== request.transactionReference) return false;
  }
  return true;
}

async function lookupRefund(secret: string, reference: string): Promise<PaystackRefundRecord | null> {
  const response = await fetch(`https://api.paystack.co/refund?reference=${encodeURIComponent(reference)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${secret}`, "Cache-Control": "no-cache" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json().catch(() => null) as PaystackRefundEnvelope | null;
  if (!response.ok || !payload?.status) throw new Error("PAYSTACK_REFUND_LOOKUP_FAILED");
  return extractRecords(payload).find((record) => record.reference === reference) || null;
}

async function listTransactionRefunds(secret: string, transactionId: string): Promise<PaystackRefundRecord[]> {
  const response = await fetch(`https://api.paystack.co/refund?transaction=${encodeURIComponent(transactionId)}&perPage=100&page=1`, {
    method: "GET",
    headers: { Authorization: `Bearer ${secret}`, "Cache-Control": "no-cache" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json().catch(() => null) as PaystackRefundEnvelope | null;
  if (!response.ok || !payload?.status) throw new Error("PAYSTACK_TRANSACTION_REFUND_LOOKUP_FAILED");
  return extractRecords(payload);
}

function toResult(record: PaystackRefundRecord, request: PaystackRefundRequest, reusedExisting: boolean): PaystackRefundResult {
  if (!matchesExpectedRefund(record, request)) throw new Error("PAYSTACK_REFUND_IDENTITY_MISMATCH");
  return {
    reference: request.reference,
    providerRefundId: record.id == null ? null : String(record.id),
    amountSubunit: request.amountSubunit,
    currency: request.currency,
    status: normalizeStatus(record.status),
    reusedExisting
  };
}

/**
 * Uses a stable merchant reference and checks Paystack before creating a refund.
 * This makes retries safe when a previous POST timed out after Paystack accepted it.
 */
export async function initiateOrRecoverPaystackRefund(
  request: PaystackRefundRequest,
  secret = process.env.PAYSTACK_SECRET_KEY
): Promise<PaystackRefundResult> {
  if (!secret) throw new Error("PAYSTACK_NOT_CONFIGURED");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(request.reference)) throw new Error("PAYSTACK_REFUND_REFERENCE_INVALID");
  if (!request.transactionReference || !request.transactionId ||
      !Number.isSafeInteger(request.amountSubunit) || request.amountSubunit <= 0 ||
      request.currency !== "GHS") {
    throw new Error("PAYSTACK_REFUND_REQUEST_INVALID");
  }

  const existing = await lookupRefund(secret, request.reference);
  if (existing) return toResult(existing, request, true);

  // Legacy/manual refunds may have been created with a different reference.
  // Never submit a second full-amount refund for the same Paystack transaction
  // until those existing records have been reconciled by a human.
  const transactionRefunds = await listTransactionRefunds(secret, request.transactionId);
  const priorRefund = transactionRefunds.find((record) =>
    record.reference !== request.reference &&
    Number(record.amount) === request.amountSubunit &&
    String(record.currency || "").toUpperCase() === request.currency
  );
  if (priorRefund) throw new Error("PAYSTACK_EXISTING_REFUND_NEEDS_REVIEW");

  let response: Response;
  let payload: PaystackRefundEnvelope | null;
  try {
    response = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
        "Cache-Control": "no-cache"
      },
      body: JSON.stringify({
        transaction: request.transactionId,
        amount: request.amountSubunit,
        currency: request.currency,
        customer_note: request.customerNote.slice(0, 250),
        merchant_note: request.merchantNote.slice(0, 500),
        reference: request.reference
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    payload = await response.json().catch(() => null) as PaystackRefundEnvelope | null;
  } catch {
    // The POST may have reached Paystack before the connection failed. Recover
    // by the same merchant reference before reporting an uncertain result.
    try {
      const recovered = await lookupRefund(secret, request.reference);
      if (recovered) return toResult(recovered, request, true);
    } catch {
      // Keep the durable local record in pending_confirmation for reconciliation.
    }
    throw new Error("PAYSTACK_REFUND_STATUS_UNCONFIRMED");
  }

  if (response.ok && payload?.status) {
    const returned = extractRecords(payload)[0];
    if (returned) return toResult(returned, request, false);
  }

  // A non-2xx or malformed response is not proof that Paystack rejected the
  // refund: verify by merchant reference before allowing a human to retry.
  try {
    const recovered = await lookupRefund(secret, request.reference);
    if (recovered) return toResult(recovered, request, true);
  } catch {
    // The caller must preserve a pending_confirmation state.
  }
  throw new Error("PAYSTACK_REFUND_STATUS_UNCONFIRMED");
}
