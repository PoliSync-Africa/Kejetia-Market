export type VendorSubscriptionPlan = "monthly" | "yearly" | "business";
export type VendorPricingTier = "introductory" | "standard" | "annual";
type SubscriptionLike = Record<string, unknown> | null | undefined;

export const VENDOR_SUBSCRIPTION_PRICING: Readonly<{
  currency: "GHS";
  trialDays: number;
  monthlyPeriodDays: number;
  annualPeriodDays: number;
  introductoryMonthlyPriceGhs: number;
  introductoryMonths: number;
  standardMonthlyPriceGhs: number;
  annualPriceGhs: number;
  legacyMonthlyPriceGhs: number;
  legacyYearlyPriceGhs: number;
}>;

export function vendorTrialWindow(startedAt: Date): { trialStartedAt: Date; trialEndsAt: Date };
export function isAwaitingFirstListing(subscription: SubscriptionLike): boolean;
export function resolveNextPeriodStart(subscription: SubscriptionLike, now: Date): Date;
export function resolveIntroductoryOffer(subscription: SubscriptionLike, now: Date): {
  eligible: boolean;
  reason: "eligible" | "introductory_months_used" | "introductory_window_ended";
  slot: number | null;
  monthsPaid: number;
  monthsRemaining: number;
};
export function quoteVendorSubscription(subscription: SubscriptionLike, plan: VendorSubscriptionPlan, now: Date): {
  plan: VendorSubscriptionPlan;
  tier: VendorPricingTier;
  amountGhs: number;
  amountSubunit: number;
  introductorySlot: number | null;
  periodStartAt: Date;
  periodEndAt: Date;
};
export function expectedPaymentAmountSubunit(payment: SubscriptionLike): number;
export function applyVerifiedVendorPayment(
  subscription: SubscriptionLike,
  payment: { plan?: unknown; pricingTier?: unknown; reference: string },
  now: Date
):
  | { ok: false; conflict: string }
  | { ok: true; plan: VendorSubscriptionPlan; tier: VendorPricingTier | "legacy"; amountGhs: number; periodStartAt: Date; periodEndAt: Date; set: Record<string, unknown> };
