/**
 * Shared Ghana mobile-number normalization for all account types and contact forms.
 * Accepts local (024...), national (23324...), and international (+23324...) input.
 */
function compactPhone(value: string) {
  return value.trim().replace(/[\s().-]/g, "");
}

export function normalizeGhanaMobilePhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = compactPhone(value);
  const e164 = raw.startsWith("+")
    ? raw
    : raw.startsWith("0")
      ? "+233" + raw.slice(1)
      : raw.startsWith("233")
        ? "+" + raw
        : /^[25]\d{8}$/.test(raw)
          ? "+233" + raw
          : "";
  return /^\+233[25]\d{8}$/.test(e164) ? e164 : null;
}

/** Preserve an international prefix while the user is typing in a phone field. */
export function formatGhanaMobileInput(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") || (digits.startsWith("233") && digits.length > 10)) {
    return "+" + digits.slice(0, 12);
  }
  return digits.slice(0, 10);
}
