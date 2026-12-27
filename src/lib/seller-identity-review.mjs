// Ghana Card verification is optional for vendors. When an applicant does send a
// card, the automatic text check only decides whether a person has to look at it:
// it never stops a registration, apart from a file that is not a usable picture.

export const GHANA_CARD_MANUAL_REVIEW_REASONS = Object.freeze({
  name_mismatch: "The name read from the card differs from the registration name.",
  date_of_birth_mismatch: "The date of birth read from the card differs from the one entered.",
  card_unreadable: "The automatic check could not read the card.",
  automatic_check_unavailable: "The automatic check was unavailable when the card was sent.",
});

/**
 * @param {{ nameMatch?: boolean, dateOfBirthMatch?: boolean, errorCode?: string }} result
 * @returns {{ accepted: boolean, automaticMatch: boolean, manualReviewReason: string | null }}
 */
export function resolveGhanaCardCheck(result) {
  const errorCode = typeof result?.errorCode === "string" ? result.errorCode : "";
  if (errorCode === "GHANA_CARD_IMAGE_INVALID") return { accepted: false, automaticMatch: false, manualReviewReason: null };
  if (errorCode === "GHANA_CARD_AI_UNREADABLE") return { accepted: true, automaticMatch: false, manualReviewReason: "card_unreadable" };
  if (errorCode) return { accepted: true, automaticMatch: false, manualReviewReason: "automatic_check_unavailable" };
  if (result?.nameMatch !== true) return { accepted: true, automaticMatch: false, manualReviewReason: "name_mismatch" };
  if (result?.dateOfBirthMatch !== true) return { accepted: true, automaticMatch: false, manualReviewReason: "date_of_birth_mismatch" };
  return { accepted: true, automaticMatch: true, manualReviewReason: null };
}

/** @param {unknown} reason */
export function describeGhanaCardManualReview(reason) {
  return typeof reason === "string" && Object.hasOwn(GHANA_CARD_MANUAL_REVIEW_REASONS, reason)
    ? GHANA_CARD_MANUAL_REVIEW_REASONS[reason]
    : null;
}
