export type PaystackRefundStatus = "pending" | "processing" | "needs-attention" | "processed" | "failed";

export interface ExpectedPaystackRefundResponse {
  reference: string;
  amountSubunit: number;
  currency: string;
  transactionReference: string;
}

export interface VerifiedPaystackRefundResponse {
  status: PaystackRefundStatus;
  id: string | null;
  message: string;
}

export function verifyPaystackRefundResponse(
  payload: unknown,
  expected: ExpectedPaystackRefundResponse
): VerifiedPaystackRefundResponse | null;
