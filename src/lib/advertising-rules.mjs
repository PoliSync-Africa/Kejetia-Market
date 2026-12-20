// Shared advertising rules: approved placement prices, the action a promotion
// offers shoppers, and when a Super Admin may confirm a payment by hand.
// Pure functions only, so routes, screens and tests agree on one source.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Approved prices in Ghana cedis: one week (up to 7 days) and one month (30 days). */
export const AD_PLACEMENT_RATES = Object.freeze({
  sponsored_product: Object.freeze({ weekly: 35, monthly: 120 }),
  sponsored_search: Object.freeze({ weekly: 50, monthly: 180 }),
  top_strip: Object.freeze({ weekly: 80, monthly: 280 }),
  category_feature: Object.freeze({ weekly: 120, monthly: 400 }),
  homepage_spotlight: Object.freeze({ weekly: 250, monthly: 850 }),
  festival_takeover: Object.freeze({ weekly: 500, monthly: 1600 })
});

/**
 * Stored statuses a promotion can hold while it is allowed to show. A confirmed
 * payment stores "active" or "scheduled"; a free (waived) promotion stays
 * "approved". Billing and the start/end dates are checked separately.
 */
export const LIVE_AD_STATUSES = Object.freeze(["approved", "active", "scheduled"]);

export const AD_CTA_TYPES = Object.freeze(["website", "message", "call", "whatsapp"]);

const CTA_LABELS = Object.freeze({ website: "Visit website", message: "Message", call: "Call", whatsapp: "WhatsApp" });

function toTime(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" || typeof value === "number") return new Date(value).getTime();
  return Number.NaN;
}

/**
 * Price for a placement and flight. Full 30-day blocks are charged the monthly
 * rate; the remaining days are charged per started week and never cost more
 * than a month. Placements without a listed rate return null (custom quote).
 */
export function quoteAdCampaign(placement, startAt, endAt) {
  const rate = Object.prototype.hasOwnProperty.call(AD_PLACEMENT_RATES, placement) ? AD_PLACEMENT_RATES[placement] : null;
  const start = toTime(startAt);
  const end = toTime(endAt);
  if (!rate || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const days = Math.max(1, Math.ceil((end - start) / DAY_MS));
  const months = Math.floor(days / 30);
  const remainingDays = days - months * 30;
  const remainder = remainingDays === 0 ? 0 : Math.min(Math.ceil(remainingDays / 7) * rate.weekly, rate.monthly);
  return { amount: months * rate.monthly + remainder, days, weeklyRate: rate.weekly, monthlyRate: rate.monthly };
}

/** Ghana number in any common form -> +233XXXXXXXXX, or null. */
export function normalizeAdPhone(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^[+\d][\d\s()-]*$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (/^233\d{9}$/.test(digits)) return "+" + digits;
  if (/^0\d{9}$/.test(digits)) return "+233" + digits.slice(1);
  return null;
}

/**
 * Validate the action a promotion offers. A campaign saved before actions
 * existed has only destinationUrl, which is read as a website action.
 */
export function normalizeAdCta(input) {
  const source = input && typeof input === "object" ? input : {};
  const rawType = typeof source.ctaType === "string" ? source.ctaType.trim().toLowerCase() : "";
  const ctaType = rawType || "website";
  if (!AD_CTA_TYPES.includes(ctaType)) return { ok: false, error: "Choose Website, Message, Call or WhatsApp as the promotion action." };
  const rawTarget = typeof source.ctaTarget === "string" && source.ctaTarget.trim()
    ? source.ctaTarget.trim()
    : ctaType === "website" && typeof source.destinationUrl === "string" ? source.destinationUrl.trim() : "";

  if (ctaType === "website") {
    if (!rawTarget) return { ok: true, ctaType, ctaTarget: "" };
    if (rawTarget.length > 1000) return { ok: false, error: "The website link is too long." };
    try {
      const parsed = new URL(rawTarget);
      if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) throw new Error("invalid");
      return { ok: true, ctaType, ctaTarget: parsed.toString() };
    } catch {
      return { ok: false, error: "Enter a valid website link beginning with https:// or http://." };
    }
  }
  if (ctaType === "call" || ctaType === "whatsapp") {
    const phone = normalizeAdPhone(rawTarget);
    if (!phone) return { ok: false, error: ctaType === "call" ? "Enter the Ghana phone number shoppers should call, for example 0241234567." : "Enter the Ghana WhatsApp number shoppers should message, for example 0241234567." };
    return { ok: true, ctaType, ctaTarget: phone };
  }
  if (!/^[a-f\d]{24}$/i.test(rawTarget)) return { ok: false, error: "Choose the live listing shoppers should message you about." };
  return { ok: true, ctaType, ctaTarget: rawTarget.toLowerCase() };
}

/** Link a shopper follows for a stored action; "" when the promotion has none. */
export function adCtaHref(campaign) {
  const result = normalizeAdCta(campaign);
  if (!result.ok || !result.ctaTarget) return "";
  if (result.ctaType === "website") return result.ctaTarget;
  if (result.ctaType === "call") return "tel:" + result.ctaTarget;
  if (result.ctaType === "message") return "/messages?productId=" + result.ctaTarget;
  const name = campaign && typeof campaign.name === "string" && campaign.name.trim() ? campaign.name.trim().slice(0, 120) : "your promotion";
  const text = `Hello, I saw "${name}" on Kejetia Online Mall. Is it still available?`;
  return "https://wa.me/" + result.ctaTarget.slice(1) + "?text=" + encodeURIComponent(text);
}

export function adCtaLabel(ctaType) {
  return Object.prototype.hasOwnProperty.call(CTA_LABELS, ctaType) ? CTA_LABELS[ctaType] : CTA_LABELS.website;
}

/**
 * A Super Admin may confirm a promotion payment by hand only when the
 * advertiser started a Paystack payment that was never confirmed
 * automatically, and the admin records the evidence they reviewed.
 */
export function manualAdPaymentDecision(campaign, evidence, now = new Date()) {
  const record = campaign && typeof campaign === "object" ? campaign : {};
  const payment = record.payment && typeof record.payment === "object" ? record.payment : {};
  if (record.billingStatus === "paid") return { ok: false, error: "This promotion is already recorded as paid." };
  if (record.billingStatus === "admin_comped") return { ok: false, error: "This promotion was published free; no payment is due." };
  if (record.status !== "approved") return { ok: false, error: "Only an approved promotion can have its payment confirmed." };
  if (record.billingStatus !== "payment_pending" || typeof payment.reference !== "string" || !payment.reference.trim()) {
    return { ok: false, error: "No started payment is waiting on this promotion. A payment can be confirmed by hand only after the advertiser has paid and Paystack has not confirmed it." };
  }
  const amount = Number(payment.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount !== Number(record.budget)) {
    return { ok: false, error: "The started payment amount does not match the approved price. Resolve the difference before confirming." };
  }
  const end = toTime(record.endAt);
  if (!Number.isFinite(end) || end <= toTime(now)) return { ok: false, error: "The promotion dates have passed. Edit the dates before confirming the payment." };
  const source = evidence && typeof evidence === "object" ? evidence : {};
  const reference = typeof source.reference === "string" ? source.reference.trim() : "";
  const note = typeof source.note === "string" ? source.note.trim() : "";
  if (reference.length < 6 || reference.length > 120) return { ok: false, error: "Enter the payment evidence reference from the advertiser's report (6 to 120 characters)." };
  if (note.length < 20) return { ok: false, error: "Describe the evidence you reviewed in at least 20 characters." };
  const start = toTime(record.startAt);
  return { ok: true, reference, note, nextStatus: Number.isFinite(start) && start > toTime(now) ? "scheduled" : "active", amount };
}
