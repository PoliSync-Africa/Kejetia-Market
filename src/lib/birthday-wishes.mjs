const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeBirthdayDate(value) {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return null;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

export function birthdayMatchesUtcDate(value, now = new Date()) {
  const birth = normalizeBirthdayDate(value);
  if (!birth || !(now instanceof Date) || !Number.isFinite(now.getTime())) return false;
  const monthDay = birth.slice(5);
  const today = now.toISOString().slice(5, 10);
  if (monthDay === today) return true;
  // February 29 birthdays are celebrated on March 1 in non-leap years.
  return monthDay === "02-29" && today === "03-01" && !isLeapYear(now.getUTCFullYear());
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function birthdayWishKey(userId, year) {
  return `birthday-wish:${Number(year)}:${String(userId)}`;
}
