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
 * Keep phone input literal so malformed formats are not silently converted
 * into the accepted format. The leading plus counts toward the 13-character
 * maximum.
 */
export function formatGhanaMobileInput(value: string) {
  return value.slice(0, 13);
}
