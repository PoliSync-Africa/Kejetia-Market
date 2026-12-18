import type { Db } from "mongodb";

type VendorCardAuthorization = {
  authorization_code?: string;
  reusable?: boolean;
  channel?: string;
  last4?: string;
  exp_month?: string | number;
  exp_year?: string | number;
};

type PendingVendorPayment = {
  autoRenewConsent?: boolean;
  autoRenewConsentAt?: Date | string | null;
  autoRenewConsentVersion?: string;
  reference?: string;
};

export function storePendingVendorCardAuthorization(input: {
  db: Db;
  userId: unknown;
  payment: PendingVendorPayment;
  authorization: VendorCardAuthorization | undefined;
  now?: Date;
}): Promise<{ stored: false; reason: string } | { stored: true; status: "pending_activation" }>;
