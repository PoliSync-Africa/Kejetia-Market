import { createSign } from "node:crypto";

export type SearchMetricRow = {
  date: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
};

export type SearchConsolePerformance = {
  status: "connected" | "not_configured" | "unavailable";
  property: string | null;
  message: string;
  totals: { clicks: number; impressions: number; ctr: number; averagePosition: number | null };
  daily: SearchMetricRow[];
  topQueries: Array<{ query: string; clicks: number; impressions: number; ctr: number; position: number | null }>;
  topPages: Array<{ page: string; clicks: number; impressions: number; ctr: number; position: number | null }>;
};

type ServiceAccount = { client_email?: string; private_key?: string; token_uri?: string };
type ApiRow = { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number };

let cachedToken: { value: string; expiresAt: number } | null = null;

function encodeBase64Url(value: string) {
  return Buffer.from(value).toString("base64url");
}

function configuredEmpty(status: SearchConsolePerformance["status"], property: string | null, message: string): SearchConsolePerformance {
  return {
    status,
    property,
    message,
    totals: { clicks: 0, impressions: 0, ctr: 0, averagePosition: null },
    daily: [],
    topQueries: [],
    topPages: [],
  };
}

async function getAccessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt > now + 60) return cachedToken.value;
  if (!account.client_email || !account.private_key) throw new Error("Invalid Search Console service account configuration.");

  const tokenUri = account.token_uri || "https://oauth2.googleapis.com/token";
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = encodeBase64Url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(account.private_key, "base64url");
  const assertion = `${unsigned}.${signature}`;
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Search Console authorization failed.");
  const payload = await response.json() as { access_token?: unknown; expires_in?: unknown };
  if (typeof payload.access_token !== "string" || !payload.access_token) throw new Error("Search Console returned no access token.");
  const expiresIn = typeof payload.expires_in === "number" && payload.expires_in > 0 ? payload.expires_in : 3600;
  cachedToken = { value: payload.access_token, expiresAt: now + expiresIn };
  return payload.access_token;
}

async function querySearchAnalytics(
  accessToken: string,
  property: string,
  startDate: string,
  endDate: string,
  dimension: "date" | "query" | "page",
  rowLimit: number,
): Promise<ApiRow[]> {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      startDate,
      endDate,
      dimensions: [dimension],
      rowLimit,
      startRow: 0,
      orderBy: [{ field: "impressions", direction: "descending" }],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Search Console performance query failed.");
  const body = await response.json() as { rows?: ApiRow[] };
  return Array.isArray(body.rows) ? body.rows : [];
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

function metricRow(row: ApiRow, key: string) {
  return {
    [key]: typeof row.keys?.[0] === "string" ? row.keys[0] : "",
    clicks: numberOrZero(row.clicks),
    impressions: numberOrZero(row.impressions),
    ctr: numberOrZero(row.ctr),
    position: typeof row.position === "number" && Number.isFinite(row.position) ? row.position : null,
  };
}

/**
 * Query Google Search Console on demand. It never fabricates estimates when the
 * property/service-account access is missing or the Google API cannot be reached.
 */
export async function getSearchConsolePerformance(startDate: string, endDate: string): Promise<SearchConsolePerformance> {
  const property = process.env.SEARCH_CONSOLE_SITE_URL?.trim() || null;
  const accountJson = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON?.trim() || "";
  if (!property || !accountJson) {
    return configuredEmpty("not_configured", property, "Connect a verified Google Search Console property to view real search impressions, clicks, and average position.");
  }

  try {
    const account = JSON.parse(accountJson) as ServiceAccount;
    const accessToken = await getAccessToken(account);
    const [dateRows, queryRows, pageRows] = await Promise.all([
      querySearchAnalytics(accessToken, property, startDate, endDate, "date", 1000),
      querySearchAnalytics(accessToken, property, startDate, endDate, "query", 10),
      querySearchAnalytics(accessToken, property, startDate, endDate, "page", 10),
    ]);
    const daily = dateRows.map(row => metricRow(row, "date") as SearchMetricRow).filter(row => /^\d{4}-\d{2}-\d{2}$/.test(row.date)).sort((a, b) => a.date.localeCompare(b.date));
    const totals = daily.reduce((result, row) => {
      result.clicks += row.clicks;
      result.impressions += row.impressions;
      if (row.position !== null) {
        result.positionWeightedSum += row.position * row.impressions;
        result.positionWeight += row.impressions;
      }
      return result;
    }, { clicks: 0, impressions: 0, positionWeightedSum: 0, positionWeight: 0 });
    const mapRows = (rows: ApiRow[], key: "query" | "page") => rows.map(row => {
      const item = metricRow(row, key);
      return {
        [key]: item[key],
        clicks: item.clicks,
        impressions: item.impressions,
        ctr: item.ctr,
        position: item.position,
      };
    });
    return {
      status: "connected",
      property,
      message: "Google Search Console data. Recent dates may be incomplete while Google finalizes its reporting.",
      totals: {
        clicks: totals.clicks,
        impressions: totals.impressions,
        ctr: totals.impressions > 0 ? totals.clicks / totals.impressions : 0,
        averagePosition: totals.positionWeight > 0 ? totals.positionWeightedSum / totals.positionWeight : null,
      },
      daily,
      topQueries: mapRows(queryRows, "query") as SearchConsolePerformance["topQueries"],
      topPages: mapRows(pageRows, "page") as SearchConsolePerformance["topPages"],
    };
  } catch {
    return configuredEmpty("unavailable", property, "Search Console is configured but its data could not be loaded. Check that the service account has access to the verified property and try again.");
  }
}
