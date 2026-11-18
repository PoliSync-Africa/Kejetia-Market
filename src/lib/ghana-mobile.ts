/**
 * Shared Ghana mobile-number validation.
 * The accepted wire and display format is strict international form only:
 * +23354 followed by exactly seven digits (13 characters including '+').
 */
export const GHANA_MOBILE_PATTERN = /^\+23354\d{7}$/;
export const GHANA_MOBILE_HTML_PATTERN = "[+]23354[0-9]{7}";
export const GHANA_MOBILE_EXAMPLE = "+233541234567";

export function normalizeGhanaMobilePhone(value: unknown): string | null {
  if (typeof value !== "string" || !GHANA_MOBILE_PATTERN.test(value)) return null;
  return value;
}

/**
 * Keep the leading plus while a user types; do not convert local or other
 * international formats into an accepted number. Server validation remains
 * strict, even when client-side formatting removes spaces from pasted values.
 */
export function formatGhanaMobileInput(value: string) {
  const hasLeadingPlus = value.startsWith("+");
  const digits = value.replace(/\D/g, "").slice(0, 12);
  return (hasLeadingPlus ? "+" : "") + digits;
}
