// Rules for complaints users file from their own account and how Super Admin
// moves them through review. Pure functions shared by routes, screens and tests.

export const COMPLAINT_CATEGORIES = Object.freeze({
  payment_not_confirmed: "I paid but my payment was not confirmed",
  suspicious_seller: "Suspicious seller or account",
  suspicious_listing: "Fake or misleading listing",
  message_abuse: "Abusive or scam message",
  other: "Something else"
});

export const COMPLAINT_STATUSES = Object.freeze(["submitted", "under_review", "resolved", "dismissed"]);
export const OPEN_COMPLAINT_STATUSES = Object.freeze(["submitted", "under_review"]);
/** A user may have at most this many complaints waiting at once. */
export const MAX_OPEN_COMPLAINTS = 5;

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Validate a complaint a signed-in user submits. */
export function validateComplaint(input) {
  const source = input && typeof input === "object" ? input : {};
  const category = text(source.category, 40);
  if (!Object.prototype.hasOwnProperty.call(COMPLAINT_CATEGORIES, category)) return { ok: false, error: "Choose what the complaint is about." };
  const description = text(source.description, 2000);
  if (description.length < 20) return { ok: false, error: "Describe what happened in at least 20 characters." };
  const paymentReference = text(source.paymentReference, 120);
  const subject = text(source.subject, 200);
  const campaignId = text(source.campaignId, 24);
  if (category === "payment_not_confirmed" && paymentReference.length < 6) {
    return { ok: false, error: "Enter the payment reference or mobile money transaction ID from your receipt or SMS." };
  }
  if (["suspicious_seller", "suspicious_listing", "message_abuse"].includes(category) && subject.length < 3) {
    return { ok: false, error: "Tell us who or what this is about: a shop name, phone number or listing link." };
  }
  if (campaignId && !/^[a-f\d]{24}$/i.test(campaignId)) return { ok: false, error: "Choose one of your own promotions." };
  return { ok: true, value: { category, description, paymentReference, subject, campaignId: campaignId.toLowerCase() } };
}

/** Submitted -> under review -> resolved or dismissed. Closed complaints stay closed. */
export function complaintStatusChange(current, next, note) {
  const allowed = current === "submitted" ? ["under_review", "resolved", "dismissed"] : current === "under_review" ? ["resolved", "dismissed"] : [];
  if (!COMPLAINT_STATUSES.includes(next) || !allowed.includes(next)) {
    return { ok: false, error: allowed.length ? "Choose a valid next step for this complaint." : "This complaint is already closed." };
  }
  const message = text(note, 1000);
  if (message.length < 10) return { ok: false, error: "Write a note of at least 10 characters. The user sees it." };
  return { ok: true, status: next, note: message };
}
