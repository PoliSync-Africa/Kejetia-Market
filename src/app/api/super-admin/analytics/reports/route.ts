import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { loadSiteAnalyticsReport, resolveAnalyticsDateRange, type AnalyticsDateRange } from "@/lib/site-analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

let reportIndexesReady: Promise<void> | null = null;

async function ensureReportIndexes() {
  if (!reportIndexesReady) {
    reportIndexesReady = getDatabase().then(db => Promise.all([
      db.collection("site_analytics_saved_reports").createIndex({ createdAt: -1 }, { name: "site_analytics_reports_created_desc" }),
      db.collection("site_analytics_saved_reports").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ttl_site_analytics_saved_reports" }),
    ])).then(() => undefined).catch(error => {
      reportIndexesReady = null;
      throw error;
    });
  }
  await reportIndexesReady;
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  try {
    await ensureReportIndexes();
    const db = await getDatabase();
    const reports = await db.collection("site_analytics_saved_reports")
      .find({}, { projection: { period: 1, from: 1, to: 1, createdAt: 1, totals: 1, searchConsoleStatus: 1, topPages: 1 } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(24)
      .toArray();
    return NextResponse.json({
      items: reports.map(report => ({
        id: report._id.toString(),
        period: typeof report.period === "string" ? report.period : "monthly",
        from: typeof report.from === "string" ? report.from : "",
        to: typeof report.to === "string" ? report.to : "",
        createdAt: report.createdAt instanceof Date ? report.createdAt.toISOString() : null,
        totals: report.totals && typeof report.totals === "object" ? report.totals : {},
        searchConsoleStatus: typeof report.searchConsoleStatus === "string" ? report.searchConsoleStatus : "unavailable",
        topPages: Array.isArray(report.topPages) ? report.topPages.slice(0, 5) : [],
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Saved report history could not be loaded." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid report request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: { "Cache-Control": "no-store" } });

  let range: AnalyticsDateRange;
  try {
    range = resolveAnalyticsDateRange(parsed.value.period, parsed.value.from as string | undefined, parsed.value.to as string | undefined);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid analytics date range." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const db = await getDatabase();
    const report = await loadSiteAnalyticsReport(db, range);
    await ensureReportIndexes();
    const createdAt = new Date();
    const result = await db.collection("site_analytics_saved_reports").insertOne({
      period: range.period,
      from: range.from,
      to: range.to,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 730 * 24 * 60 * 60 * 1000),
      createdByRole: "super_admin",
      totals: report.totals,
      searchConsoleStatus: report.searchVisibility.status,
      topPages: report.topPages.slice(0, 5),
    });
    return NextResponse.json({
      ok: true,
      item: {
        id: result.insertedId.toString(),
        period: range.period,
        from: range.from,
        to: range.to,
        createdAt: createdAt.toISOString(),
        totals: report.totals,
        searchConsoleStatus: report.searchVisibility.status,
        topPages: report.topPages.slice(0, 5),
      },
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Analytics report could not be saved." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
