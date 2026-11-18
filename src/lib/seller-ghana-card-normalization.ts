import { createHmac } from "node:crypto";

/** Normalize person-name text for comparison with printed Latin-script card fields. */
export function normalizeIdentityText(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** Match each submitted first-name and surname token against the printed card name. */
export function doesPrintedNameMatchApplicant(fullName: string, firstName: string, surname: string): boolean {
  const cardNameTokens = new Set(normalizeIdentityText(fullName));
  const firstNameTokens = normalizeIdentityText(firstName);
  const surnameTokens = normalizeIdentityText(surname);
  return firstNameTokens.length > 0 && surnameTokens.length > 0 &&
    firstNameTokens.every((token) => cardNameTokens.has(token)) &&
    surnameTokens.every((token) => cardNameTokens.has(token));
}

/** Validate both the ISO layout and the actual UTC calendar date. */
export function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Bind a successful AI text check to one account and the exact applicant data
 * submitted with that card. This detects stale verification after fields change;
 * it is not an authenticity signature or proof of physical identity.
 */
export function createGhanaCardApplicantDetailsFingerprint(
  userId: string,
  firstName: string,
  surname: string,
  dateOfBirth: string,
): string {
  const secret = [process.env.GHANA_CARD_BINDING_SECRET, process.env.AUTH_SECRET, process.env.GEMINI_API_KEY]
    .find((candidate): candidate is string => typeof candidate === "string" && candidate.length >= 32);
  if (!secret) throw new Error("GHANA_CARD_BINDING_SECRET_NOT_CONFIGURED");
  const payload = [
    userId.trim(),
    normalizeIdentityText(firstName).join(" "),
    normalizeIdentityText(surname).join(" "),
    dateOfBirth.trim(),
  ];
  return createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
}
