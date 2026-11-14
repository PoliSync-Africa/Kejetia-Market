const REFUND_API_URL = "https://api.paystack.co/refund";

const PROVIDER_TO_INTERNAL_STATUS = {
  pending: "pending",
  processing: "processing",
  "needs-attention": "needs_attention",
  processed: "processed",
  failed: "failed",
  reversed: "reversed",
};

export function toPaystackMinorUnits(amountGhs) {
  if (typeof amountGhs !== "number" || !Number.isFinite(amountGhs) || amountGhs <= 0) {
    throw new RangeError("Refund amount must be greater than zero.");
  }
  const scaled = amountGhs * 100;
  const amountMinor = Math.round(scaled);
  if (!Number.isSafeInteger(amountMinor) || Math.abs(scaled - amountMinor) > 1e-7) {
    throw new RangeError("Refund amount must have no more than two decimal places.");
  }
  return amountMinor;
}

export function buildPaystackRefundReference(caseId) {
  if (typeof caseId !== "string" || !/^[a-f0-9]{24}$/i.test(caseId)) {
    throw new TypeError("A valid dispute case ID is required.");
  }
  return `kmrefund_${caseId.toLowerCase()}`;
}

export function normalizePaystackRefundStatus(value) {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  return PROVIDER_TO_INTERNAL_STATUS[raw] || "provider_outcome_unknown";
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalizeRefundResult(data, requestedReference) {
  if (!data || typeof data !== "object") return null;
  const providerStatus = typeof data.status === "string" ? data.status.toLowerCase() : "";
  const status = normalizePaystackRefundStatus(providerStatus);
  if (status === "provider_outcome_unknown") return null;
  const returnedReference = typeof data.reference === "string" ? data.reference : requestedReference;
  if (returnedReference.toLowerCase() !== requestedReference.toLowerCase()) return null;
  return {
    outcome: "accepted",
    status,
    providerStatus,
    providerRefundId: typeof data.id === "number" || typeof data.id === "string" ? String(data.id) : null,
    expectedAt: typeof data.expected_at === "string" ? data.expected_at : null,
    message: typeof data.message === "string" ? data.message.slice(0, 240) : "",
  };
}

async function findExistingRefund(secretKey, refundReference, fetchImpl) {
  try {
    const response = await fetchImpl(
      `${REFUND_API_URL}?reference=${encodeURIComponent(refundReference)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${secretKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) return null;
    const payload = await readJson(response);
    if (payload?.status !== true || !Array.isArray(payload.data)) return null;
    const found = payload.data.find(
      (item) => typeof item?.reference === "string"
        && item.reference.toLowerCase() === refundReference.toLowerCase(),
    );
    return normalizeRefundResult(found, refundReference);
  } catch {
    return null;
  }
}

/**
 * Submit one Paystack refund using a stable, caller-supplied unique reference.
 * When a request times out or the provider reports a duplicate reference, look
 * up that same reference before reporting an ambiguous result. Never generate a
 * second provider reference during a retry.
 */
export async function submitPaystackRefund({
  secretKey,
  transactionReference,
  amountMinor,
  currency,
  refundReference,
  customerNote,
  merchantNote,
}, fetchImpl = fetch) {
  const body = {
    transaction: transactionReference,
    amount: amountMinor,
    currency,
    reference: refundReference,
    customer_note: customerNote,
    merchant_note: merchantNote,
  };

  let response;
  let payload;
  try {
    response = await fetchImpl(REFUND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    payload = await readJson(response);
  } catch {
    const existing = await findExistingRefund(secretKey, refundReference, fetchImpl);
    return existing || {
      outcome: "unknown",
      status: "provider_outcome_unknown",
      providerStatus: null,
      providerRefundId: null,
      expectedAt: null,
      message: "Paystack's response could not be confirmed.",
    };
  }

  if (response.ok && payload?.status === true) {
    const normalized = normalizeRefundResult(payload.data, refundReference);
    if (normalized) return normalized;
    return {
      outcome: "unknown",
      status: "provider_outcome_unknown",
      providerStatus: null,
      providerRefundId: null,
      expectedAt: null,
      message: "Paystack accepted a response that could not be matched safely.",
    };
  }

  const providerMessage = typeof payload?.message === "string" ? payload.message.slice(0, 240) : "";
  const duplicateReference = response.status === 409 || /already exists|duplicate refund reference/i.test(providerMessage);
  if (duplicateReference || response.status >= 500) {
    const existing = await findExistingRefund(secretKey, refundReference, fetchImpl);
    if (existing) return existing;
    return {
      outcome: "unknown",
      status: "provider_outcome_unknown",
      providerStatus: null,
      providerRefundId: null,
      expectedAt: null,
      message: "The refund outcome could not be confirmed. Retry only with the same refund reference.",
    };
  }

  return {
    outcome: "rejected",
    status: "failed",
    providerStatus: null,
    providerRefundId: null,
    expectedAt: null,
    message: providerMessage || "Paystack rejected the refund request.",
  };
}
