/** Shared strict Ghana mobile-number validation for all account types and contact forms. */
export function normalizeGhanaMobilePhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^\\+233[25]\\d{8}$/.test(value) ? value : null;
}

/** Preserve a leading plus while typing; validation accepts only +233 followed by nine digits. */
export function formatGhanaMobileInput(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\\D/g, "");
  if (trimmed.startsWith("+")) return "+" + digits.slice(0, 12);
  return digits.slice(0, 13);
}
