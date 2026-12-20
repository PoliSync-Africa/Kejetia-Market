// Rules shared by Kejetia AI Assist, the top announcement bar, one-tap Boost,
// complaint evidence and business tracking. Pure functions only, so routes,
// screens and tests agree on one source.

import { quoteAdCampaign } from "./advertising-rules.mjs";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Longest text that reads well in one pass of the top announcement bar. */
export const ANNOUNCEMENT_FIT_CHARS = 60;

/** Animated text styles a top-bar promotion may use instead of an image. */
export const TEXT_ANIMATIONS = Object.freeze(["none", "pulse", "wave", "highlight"]);

export function normalizeTextAnimation(value) {
  return typeof value === "string" && TEXT_ANIMATIONS.includes(value) ? value : "none";
}

const oneLine = (value) => (typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : "");

/**
 * Make announcement text fit the bar without help from the assistant: tidy the
 * spacing and, when it is still too long, cut at the last whole word.
 */
export function fitAnnouncementText(value, maxChars = ANNOUNCEMENT_FIT_CHARS) {
  const text = oneLine(value);
  if (text.length <= maxChars) return { text, shortened: false };
  const room = text.slice(0, maxChars - 1);
  const lastSpace = room.lastIndexOf(" ");
  const cut = (lastSpace >= Math.floor(maxChars / 2) ? room.slice(0, lastSpace) : room).replace(/[\s,;:.!?-]+$/, "");
  return { text: cut + "…", shortened: true };
}

/** Accept the assistant's rewrite only when it is real text that fits. */
export function acceptAnnouncementRewrite(original, rewrite, maxChars = ANNOUNCEMENT_FIT_CHARS) {
  const text = oneLine(rewrite).replace(/^["'“”]+|["'“”]+$/g, "");
  if (text.length >= 8 && text.length <= maxChars) return { text, source: "assistant" };
  const fallback = fitAnnouncementText(original, maxChars);
  return { text: fallback.text, source: fallback.shortened ? "shortened" : "unchanged" };
}

/** The product categories a vendor may list under. */
export const LISTING_CATEGORIES = Object.freeze([
  "Electronics", "Phones & Tablets", "Computing", "Fashion", "Home & Living",
  "Beauty & Personal Care", "Health", "Groceries", "Baby & Kids",
  "Sports & Outdoors", "Automotive", "Books & Stationery", "Toys & Games",
  "Jewellery & Accessories", "Tools & Hardware", "Other"
]);

/** Keep only a usable title, description and listed category from a draft. */
export function sanitizeListingDraft(value) {
  const source = value && typeof value === "object" ? value : {};
  const name = oneLine(source.name).slice(0, 160);
  const description = typeof source.description === "string"
    ? source.description.replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 4000)
    : "";
  const requested = oneLine(source.category).toLowerCase();
  const category = LISTING_CATEGORIES.find((item) => item.toLowerCase() === requested) || "";
  if (!name || description.length < 20) return { ok: false, error: "Kejetia AI Assist could not write a usable draft from those notes. Add a little more detail or fill the form in yourself." };
  return { ok: true, value: { name, description, category } };
}

/** One-tap Boost: sponsored product for 7 or 30 days at the approved prices. */
export const BOOST_PLACEMENT = "sponsored_product";
export const BOOST_DAYS = Object.freeze([7, 30]);
/** A boost starts a day after it is sent, leaving time for review and payment. */
export const BOOST_START_DELAY_HOURS = 24;

export function planBoost(days, now = new Date()) {
  const length = Number(days);
  if (!BOOST_DAYS.includes(length)) return { ok: false, error: "Choose 7 days or 30 days for the boost." };
  const startAt = new Date(now.getTime() + BOOST_START_DELAY_HOURS * HOUR_MS);
  const endAt = new Date(startAt.getTime() + length * DAY_MS);
  const quote = quoteAdCampaign(BOOST_PLACEMENT, startAt, endAt);
  if (!quote) return { ok: false, error: "Boost prices are not available right now." };
  return { ok: true, placement: BOOST_PLACEMENT, days: length, startAt, endAt, amount: quote.amount };
}

/** Only a vendor's own live listing with a photo can be boosted. */
export function boostEligibility(product, sellerId) {
  if (!product || typeof product !== "object" || String(product.sellerId || "") !== String(sellerId || "")) {
    return { ok: false, error: "This listing is not in your shop." };
  }
  if (product.status !== "active") return { ok: false, error: "Only a live listing can be boosted. Resume the listing first." };
  if (typeof product.stock === "number" && product.stock < 1) return { ok: false, error: "This listing is out of stock. Add stock before boosting it." };
  const image = typeof product.image === "string" && product.image ? product.image : Array.isArray(product.images) ? product.images.find((item) => typeof item === "string" && item) : "";
  if (!image) return { ok: false, error: "Add a photo to this listing before boosting it." };
  return { ok: true, image };
}

/** A promotion created by Boost carries the listing it promotes. */
export function isBoostCampaign(campaign) {
  return Boolean(campaign && typeof campaign === "object" && campaign.placement === BOOST_PLACEMENT && /^[a-f\d]{24}$/i.test(String(campaign.boostProductId || "")));
}

/**
 * Where sponsored listings sit among the product cards: after the fourth card,
 * then every twelve cards. Never an empty slot when there is nothing to show.
 */
export function sponsoredSlotPositions(productCount, sponsoredCount, first = 4, every = 12) {
  const positions = [];
  for (let index = 0; index < sponsoredCount; index += 1) {
    const position = first + index * every;
    if (position >= productCount) break;
    positions.push(position);
  }
  return positions;
}

/** Complaint evidence: up to three private photos the reporter uploaded. */
export const MAX_COMPLAINT_EVIDENCE = 3;

export function complaintEvidencePrefix(userId) {
  return /^[a-f\d]{24}$/i.test(String(userId || "")) ? `complaint-evidence/${String(userId).toLowerCase()}/` : "";
}

export function validateComplaintEvidenceKeys(value, userId) {
  if (value === undefined || value === null) return { ok: true, keys: [] };
  const prefix = complaintEvidencePrefix(userId);
  if (!Array.isArray(value) || !prefix) return { ok: false, error: "The attached evidence is not valid. Remove it and attach it again." };
  if (value.length > MAX_COMPLAINT_EVIDENCE) return { ok: false, error: `Attach at most ${MAX_COMPLAINT_EVIDENCE} photos.` };
  const keys = [];
  for (const item of value) {
    if (typeof item !== "string" || !item.startsWith(prefix) || !/^[a-f\d-]{36}\.(?:webp|jpg|png)$/i.test(item.slice(prefix.length))) {
      return { ok: false, error: "The attached evidence is not valid. Remove it and attach it again." };
    }
    if (!keys.includes(item)) keys.push(item);
  }
  return { ok: true, keys };
}

/** Business moments counted for the Super Admin: never names, phones or text. */
export const BUSINESS_EVENTS = Object.freeze(["promotion_submission", "payment_confirmation", "complaint_submission"]);
const EVENT_DETAIL_KEYS = Object.freeze(["placement", "source", "method", "category", "role"]);

export function businessEventRecord(event, details, now = new Date()) {
  if (!BUSINESS_EVENTS.includes(event)) return null;
  const source = details && typeof details === "object" ? details : {};
  const record = { event, createdAt: now };
  for (const key of EVENT_DETAIL_KEYS) {
    const value = source[key];
    if (typeof value === "string" && /^[a-z0-9_]{1,40}$/.test(value)) record[key] = value;
  }
  if (typeof source.amount === "number" && Number.isFinite(source.amount) && source.amount >= 0) record.amount = Math.round(source.amount * 100) / 100;
  if (typeof source.evidenceCount === "number" && Number.isSafeInteger(source.evidenceCount) && source.evidenceCount >= 0) record.evidenceCount = source.evidenceCount;
  if (source.assisted === true) record.assisted = true;
  if (/^[a-f\d]{24}$/i.test(String(source.campaignId || ""))) record.campaignId = String(source.campaignId).toLowerCase();
  return record;
}
