import type { Db, MongoClient, Document } from "mongodb";

export type JobsCareersPaymentTransaction = {
  id?: string | number;
  status?: string;
  reference?: string;
  amount?: string | number;
  currency?: string;
  customer?: { email?: string };
  paid_at?: string;
  channel?: string;
  authorization?: { authorization_code?: string; reusable?: boolean };
};

export type JobsCareersActivationResult = {
  activated: boolean;
  alreadyApplied: boolean;
  type: string;
  expiresAt: Date;
  autoRenewRequested: boolean;
  autoRenewEnabled: boolean;
};

export function activateVerifiedJobsPayment(input: {
  db: Db;
  client: MongoClient;
  payment: Document;
  transaction: JobsCareersPaymentTransaction;
}): Promise<JobsCareersActivationResult>;
