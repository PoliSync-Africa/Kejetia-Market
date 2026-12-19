import type { Db } from "mongodb";

type VerifiedCardAuthorization = {
  authorization_code?: string;
  reusable?: boolean;
  channel?: string;
  last4?: string;
  exp_month?: string | number;
  exp_year?: string | number;
};

type VendorSubscriptionPayment = {
  autoRenewConsent?: boolean;
  autoRenewConsentAt?: Date | string | null;
  autoRenewConsentVersion?: string;
  reference?: string;
  [key: string]: unknown;
};

export function storePendingVendorCardAuthorization(input: {
  db: Db;
  userId: unknown;
  payment: VendorSubscriptionPayment | null | undefined;
  authorization?: VerifiedCardAuthorization | null;
  now?: Date;
}): Promise<{ stored: true; status: "pending_activation" } | { stored: false; reason: string }>;
