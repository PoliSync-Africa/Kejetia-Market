/** Shared strict Ghana phone validation. Accept only +233 followed by exactly nine digits; do not infer mobile-network prefixes. */
export function normalizeGhanaMobilePhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^\+233\d{9}$/.test(value) ? value : null;
}

/** Keep the international +233 prefix while typing; the final value is exactly 13 characters. */
export function formatGhanaMobileInput(value: string): string {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") || digits.startsWith("233")) {
    return "+" + digits.slice(0, 12);
  }
  return digits.slice(0, 13);
}
