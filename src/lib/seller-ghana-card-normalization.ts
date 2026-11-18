import { createHash } from "node:crypto";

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
  const payload = [
    userId.trim(),
    normalizeIdentityText(firstName).join(" "),
    normalizeIdentityText(surname).join(" "),
    dateOfBirth.trim(),
  ];
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
