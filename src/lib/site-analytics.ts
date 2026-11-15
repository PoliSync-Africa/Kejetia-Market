import type { Db } from "mongodb";
import { getSearchConsolePerformance, type SearchConsolePerformance } from "@/lib/search-console";
import { isAnalyticsPeriod } from "@/lib/site-analytics-policy";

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

function dayKeys(from: string, to: string): string[] {
  const start = parseDateKey(from);
  const end = parseDateKey(to);
  if (!start || !end) return [];
  const result: string[] = [];
  for (const cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) result.push(dayKey(cursor));
  return result;
}

function finiteNonNegative(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

export type SiteAnalyticsReport = {
  period: AnalyticsPeriod;
  from: string;
  to: string;
  generatedAt: string;
  totals: {
    pageViews: number;
    uniqueVisitorSessions: number;
    searchImpressions: number;
    searchClicks: number;
    searchCtr: number;
    averageSearchPosition: number | null;
  };
  daily: Array<{
    date: string;
    pageViews: number;
    uniqueVisitorSessions: number;
    searchImpressions: number;
    searchClicks: number;
  }>;
  topPages: Array<{ path: string; pageViews: number }>;
  searchVisibility: SearchConsolePerformance;
};

export async function loadSiteAnalyticsReport(db: Db, range: AnalyticsDateRange): Promise<SiteAnalyticsReport> {
  const [dailyRecords, topPageRecords, searchVisibility] = await Promise.all([
    db.collection<{ date: string; pageViews?: number; uniqueVisitors?: number }>("site_analytics_daily")
      .find({ date: { $gte: range.from, $lte: range.to } }, { projection: { date: 1, pageViews: 1, uniqueVisitors: 1 } })
      .sort({ date: 1 })
      .toArray(),
    db.collection<{ _id: string; pageViews: number }>("site_analytics_page_daily").aggregate([
      { $match: { date: { $gte: range.from, $lte: range.to } } },
      { $group: { _id: "$path", pageViews: { $sum: "$pageViews" } } },
      { $sort: { pageViews: -1, _id: 1 } },
      { $limit: 10 },
    ]).toArray(),
    getSearchConsolePerformance(range.from, range.to),
  ]);

  const metricsByDate = new Map(dailyRecords.map(row => [row.date, row]));
  const searchByDate = new Map(searchVisibility.daily.map(row => [row.date, row]));
  const daily = dayKeys(range.from, range.to).map(date => {
    const row = metricsByDate.get(date);
    const search = searchByDate.get(date);
    return {
      date,
      pageViews: finiteNonNegative(row?.pageViews),
      uniqueVisitorSessions: finiteNonNegative(row?.uniqueVisitors),
      searchImpressions: finiteNonNegative(search?.impressions),
      searchClicks: finiteNonNegative(search?.clicks),
    };
  });
  const totals = daily.reduce((result, row) => {
    result.pageViews += row.pageViews;
    result.uniqueVisitorSessions += row.uniqueVisitorSessions;
    result.searchImpressions += row.searchImpressions;
    result.searchClicks += row.searchClicks;
    return result;
  }, { pageViews: 0, uniqueVisitorSessions: 0, searchImpressions: 0, searchClicks: 0 });
  const averageSearchPosition = searchVisibility.totals.averagePosition;
  return {
    ...range,
    generatedAt: new Date().toISOString(),
    totals: {
      ...totals,
      searchCtr: searchVisibility.totals.ctr,
      averageSearchPosition: averageSearchPosition === null ? null : finiteNonNegative(averageSearchPosition),
    },
    daily,
    topPages: topPageRecords.map(row => ({
      path: typeof row._id === "string" ? row._id : "/",
      pageViews: finiteNonNegative(row.pageViews),
    })),
    searchVisibility,
  };
}
