import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { loadSiteAnalyticsReport, resolveAnalyticsDateRange, type AnalyticsDateRange } from "@/lib/site-analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[\t\r ]*[=+\-@]/.test(raw) ? "'" + raw : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const params = new URL(request.url).searchParams;
  let range: AnalyticsDateRange;
  try {
    range = resolveAnalyticsDateRange(params.get("period"), params.get("from"), params.get("to"));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid analytics date range." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const report = await loadSiteAnalyticsReport(await getDatabase(), range);
    if (params.get("format") === "csv") {
      const rows = [
        ["Date", "Page views", "Unique visitor sessions (estimated)", "Google Search impressions (blank when not connected)", "Google Search clicks (blank when not connected)"],
        ...report.daily.map(day => [
          day.date,
          day.pageViews,
          day.uniqueVisitorSessions,
          report.searchVisibility.status === "connected" ? day.searchImpressions : "",
          report.searchVisibility.status === "connected" ? day.searchClicks : "",
        ]),
      ];
      const csv = rows.map(row => row.map(csvCell).join(",")).join("\r\n");
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="kejetia-analytics-${range.period}-${range.from}-${range.to}.csv"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return NextResponse.json({
      ...report,
      visitorMeasurement: {
        status: "consent-gated",
        description: "First-party public page views are recorded only after analytics opt-in. Visitor counts represent pseudonymous browser sessions, not verified people.",
        rawEventRetentionDays: 90,
        ipAddressesStoredInAnalytics: false,
        accountIdentifiersStoredInAnalytics: false,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Analytics report could not be loaded. Please retry." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
