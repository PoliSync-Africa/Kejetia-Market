export type JobDraftKind = "seeker_profile" | "vacancy";
export type NormalizedJobDraft =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; error: string };

export const JOBS_CAREERS_PRICING: Readonly<{
  feesEnabled: false;
  seekerProfileGhs: 30;
  hirerPackageGhs: 50;
  validityDays: 60;
  expiryNoticeDays: 7;
  vacanciesPerPackage: 2;
}>;

export function getJobExpiryDate(verifiedPaymentAt: Date | string | number): Date;
export function shouldSendExpiryNotice(expiresAt: Date | string | number, now?: Date | string | number): boolean;
export function normalizeJobDraft(input: unknown, kind: string): NormalizedJobDraft;
export function canPublishVacancy(vacancy: Record<string, unknown> | null | undefined, payment: Record<string, unknown> | null | undefined): boolean;
