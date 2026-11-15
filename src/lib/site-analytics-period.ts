export type AnalyticsPeriod = "daily" | "weekly" | "monthly" | "annual";
export type AnalyticsDateRange = { period: AnalyticsPeriod; from: string; to: string };

function parseDateKey(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function isAnalyticsPeriod(value: unknown): value is AnalyticsPeriod {
  return value === "daily" || value === "weekly" || value === "monthly" || value === "annual";
}

export function resolveAnalyticsDateRange(
  periodInput: unknown,
  fromInput?: string | null,
  toInput?: string | null,
  now = new Date(),
): AnalyticsDateRange {
  const period: AnalyticsPeriod = isAnalyticsPeriod(periodInput) ? periodInput : "monthly";
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let from: Date;
  let to: Date;

  if (fromInput || toInput) {
    const parsedFrom = parseDateKey(fromInput);
    const parsedTo = parseDateKey(toInput);
    if (!parsedFrom || !parsedTo || parsedFrom > parsedTo) throw new RangeError("Choose a valid start date and end date.");
    if (parsedTo > today) throw new RangeError("The report end date cannot be in the future.");
    from = parsedFrom;
    to = parsedTo;
  } else {
    to = today;
    from = new Date(today);
    if (period === "weekly") from.setUTCDate(from.getUTCDate() - 6);
    else if (period === "monthly") from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    else if (period === "annual") from = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  }

  const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
  if (days < 1 || days > 370) throw new RangeError("Analytics reports are limited to a 370-day date range.");
  return { period, from: dayKey(from), to: dayKey(to) };
}
