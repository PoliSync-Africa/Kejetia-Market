export type PaystackRefundInternalStatus =
  | "pending"
  | "processing"
  | "needs_attention"
  | "processed"
  | "failed"
  | "reversed"
  | "provider_outcome_unknown";

export type PaystackRefundSubmission =
  | {
      outcome: "accepted";
      status: Exclude<PaystackRefundInternalStatus, "provider_outcome_unknown">;
      providerStatus: string;
      providerRefundId: string | null;
      expectedAt: string | null;
      message: string;
    }
  | {
      outcome: "rejected" | "unknown";
      status: "failed" | "provider_outcome_unknown";
      providerStatus: string | null;
      providerRefundId: string | null;
      expectedAt: string | null;
      message: string;
    };

export function toPaystackMinorUnits(amountGhs: number): number;
export function buildPaystackRefundReference(caseId: string): string;
export function normalizePaystackRefundStatus(value: unknown): PaystackRefundInternalStatus;
export function submitPaystackRefund(
  input: {
    secretKey: string;
    transactionReference: string;
    amountMinor: number;
    currency: string;
    refundReference: string;
    customerNote: string;
    merchantNote: string;
  },
  fetchImpl?: typeof fetch,
): Promise<PaystackRefundSubmission>;
