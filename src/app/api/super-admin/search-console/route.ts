import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { validateSearchConsoleDateRange } from "@/lib/marketplace-analytics";

export const dynamic = "force-dynamic";
type SearchRow = { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number };

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const clientId = process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN;
  const siteUrl = process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL;
  if (!clientId || !clientSecret || !refreshToken || !siteUrl) return NextResponse.json({ configured: false, message: "Connect Google Search Console by configuring the OAuth client, refresh token and verified property URL in the deployment secret manager.", rows: [] }, { headers: { "Cache-Control": "no-store" } });
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
      cache: "no-store", signal: AbortSignal.timeout(10000)
    });
    const token: { access_token?: string } = await tokenResponse.json();
    if (!tokenResponse.ok || typeof token.access_token !== "string") return NextResponse.json({ configured: true, connected: false, message: "Google Search Console authentication failed. Check the OAuth credentials and refresh token.", rows: [] }, { status: 502, headers: { "Cache-Control": "no-store" } });
    const url = new URL(request.url);
    const end = new Date(); end.setUTCDate(end.getUTCDate() - 3);
    const start = new Date(end); start.setUTCDate(start.getUTCDate() - 27);
    const date = (d: Date) => d.toISOString().slice(0, 10);
    const requestedStartDate = url.searchParams.get("startDate");
    const requestedEndDate = url.searchParams.get("endDate");
    const body = { startDate: requestedStartDate === null ? date(start) : requestedStartDate, endDate: requestedEndDate === null ? date(end) : requestedEndDate, dimensions: ["query"], rowLimit: 25, dataState: "final" };
    const rangeError = validateSearchConsoleDateRange(body.startDate, body.endDate);
    if (rangeError) return NextResponse.json({ error: rangeError }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const response = await fetch("https://searchconsole.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(siteUrl) + "/searchAnalytics/query", {
      method: "POST", headers: { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" },
      body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000)
    });
    const payload: { rows?: SearchRow[] } = await response.json();
    if (!response.ok) return NextResponse.json({ configured: true, connected: false, message: "Search Console could not return data for this property. Confirm property access and date range.", rows: [] }, { status: 502, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ configured: true, connected: true, range: { startDate: body.startDate, endDate: body.endDate }, rows: (Array.isArray(payload.rows) ? payload.rows : []).map(row => ({ query: row.keys?.[0] || "(unknown)", clicks: row.clicks || 0, impressions: row.impressions || 0, ctr: Number(((row.ctr || 0) * 100).toFixed(2)), averagePosition: Number((row.position || 0).toFixed(2)) })) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ configured: true, connected: false, message: "Search Console is temporarily unavailable. Retry later.", rows: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
