import { NextRequest, NextResponse } from "next/server";
import { getDirectPreviewHostname, isDirectPreviewRequest } from "@/lib/origin-staging-host.mjs";
import { getDatabase } from "@/lib/mongodb";

const ORIGIN_HEADER = "x-kejetia-origin-verify";
const MIN_SECRET_LENGTH = 32;
// Only the hostname Render assigns to this running PR-preview service can qualify
// for the direct-preview exception. Production's Render hostname never matches.
const directPreviewHost = getDirectPreviewHostname(process.env.RENDER_EXTERNAL_HOSTNAME);

// These exact POST endpoints validate an endpoint-specific Bearer secret before
// any database work. They may be called by trusted automation without depending
// on the public Cloudflare Worker path. Never broaden this allowlist.
// Payment webhooks are server-to-server requests. Their handlers authenticate the raw
// payload with provider signatures, so they must reach the handler before origin checks.
// Keep this list exact and POST-only; do not bypass origin protection for other APIs.
const PAYMENT_WEBHOOK_ORIGIN_BYPASS_PATHS = new Set([
  "/api/payments/paystack/webhook",
  "/api/payments/flutterwave/webhook",
]);

const CRON_ORIGIN_BYPASS_PATHS = new Set([
  "/api/cron/expire-vendor-subscriptions",
  "/api/internal/migrations/seller-store-name",
  "/api/cron/expire-unpaid-orders",
  "/api/cron/retry-order-emails",
  "/api/cron/auto-confirm-delivery",
  "/api/cron/purge-scheduled-account-deletions",
  "/api/cron/analytics-reports",
  "/api/cron/send-birthday-wishes",
]);

async function matchesSecret(actual: string, expected: string): Promise<boolean> {
  // Hash both values so the comparison always processes fixed-length digests.
  const encoder = new TextEncoder();
  const [actualDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(actual)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);

  const actualBytes = new Uint8Array(actualDigest);
  const expectedBytes = new Uint8Array(expectedDigest);
  let difference = 0;

  for (let index = 0; index < actualBytes.length; index += 1) {
    difference |= actualBytes[index] ^ expectedBytes[index];
  }

  return difference === 0;
}

function isUnsafeMethod(method: string) {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}

const PUBLIC_DISCOVERY_PATHS = new Set([
  "/robots.txt",
  "/llms.txt",
  "/.well-known/ard.json",
  "/manifest.webmanifest",
  "/sitemap.xml",
]);

const PUBLIC_ORIGIN_HOSTS = new Set([
  "kejetiaonlinemall.com",
  "www.kejetiaonlinemall.com",
  ...(directPreviewHost ? [directPreviewHost] : []),
]);

function hasValidRequestOrigin(request: NextRequest) {
  // The Cloudflare Worker forwards requests to Render's internal .onrender.com
  // hostname. Comparing Origin to request.nextUrl.origin therefore rejects
  // legitimate browser writes. The Worker overwrites x-forwarded-host/proto
  // and injects the verification secret; after that secret is validated below,
  // these forwarded values identify the public origin that reached the Worker.
  //
  // Render's own preview hostname is included only for that service's preview origin.
  // Production domains remain restricted to requests authenticated by the Worker secret.
  const origin = request.headers.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;

  const forwardedHost = request.headers.get("x-forwarded-host")?.toLowerCase();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.toLowerCase();
  let expectedOrigin: string;

  if (forwardedHost || forwardedProto) {
    if (
      !forwardedHost ||
      !PUBLIC_ORIGIN_HOSTS.has(forwardedHost) ||
      forwardedProto !== "https"
    ) {
      return false;
    }
    expectedOrigin = `https://${forwardedHost}`;
  } else {
    // Preserve local development and direct same-origin behavior where trusted
    // proxy headers are absent.
    expectedOrigin = request.nextUrl.origin;
  }

  try {
    return new URL(origin).origin === expectedOrigin;
  } catch {
    return false;
  }
}

type MaintenanceState = { _id: string; maintenanceMode?: "off" | "on" | "scheduled"; maintenanceStartAt?: Date | string | null; maintenanceEndAt?: Date | string | null };
let maintenanceCache: { checkedAt: number; active: boolean } | null = null;
const MAINTENANCE_CACHE_TTL_MS = 5000;

async function isMaintenanceActive(): Promise<boolean> {
  const now = Date.now();
  if (maintenanceCache && now - maintenanceCache.checkedAt < MAINTENANCE_CACHE_TTL_MS) return maintenanceCache.active;
  try {
    const db = await getDatabase();
    const settings = await db.collection<MaintenanceState>("platform_settings").findOne(
      { _id: "marketplace" },
      { projection: { maintenanceMode: 1, maintenanceStartAt: 1, maintenanceEndAt: 1 } }
    );
    const mode = settings?.maintenanceMode;
    const start = settings?.maintenanceStartAt;
    const end = settings?.maintenanceEndAt;
    const startMs = start ? new Date(start).getTime() : NaN;
    const endMs = end ? new Date(end).getTime() : NaN;
    const active = mode === "on" || (mode === "scheduled" && Number.isFinite(startMs) && Number.isFinite(endMs) && now >= startMs && now < endMs);
    maintenanceCache = { checkedAt: now, active };
    return active;
  } catch {
    // Fail open if the database cannot be reached; maintenance control must not
    // turn a database incident into an unintended full-site outage.
    maintenanceCache = { checkedAt: now, active: false };
    return false;
  }
}

function canBypassMaintenance(pathname: string) {
  return pathname === "/maintenance" ||
    pathname === "/super-admin" || pathname.startsWith("/super-admin/") ||
    pathname === "/admin" || pathname.startsWith("/admin/") ||
    pathname.startsWith("/api/super-admin/") ||
    pathname.startsWith("/api/admin/") ||
    pathname === "/api/health" ||
    pathname === "/api/payments/paystack/webhook" ||
    pathname === "/api/payments/flutterwave/webhook" ||
    CRON_ORIGIN_BYPASS_PATHS.has(pathname) ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/.well-known/");
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // These are intentionally public, read-only discovery documents. Allow only
  // GET/HEAD for the exact paths so crawlers can fetch them without the Worker
  // origin-verification header; this does not grant access to application pages or APIs.
  if (["GET", "HEAD"].includes(request.method.toUpperCase()) && PUBLIC_DISCOVERY_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // Render uses this unauthenticated endpoint for service health checks.
  // It must return only non-sensitive health status and no configuration data.
  if (
    pathname === "/api/health" ||
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/_next/image/") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  // Only the exact POST cron/migration endpoints and provider webhooks bypass
  // origin verification. Cron/migration handlers validate Bearer secrets; payment
  // webhook handlers validate their provider signatures before processing payloads.
  if (
    request.method.toUpperCase() === "POST" &&
    (CRON_ORIGIN_BYPASS_PATHS.has(pathname) || PAYMENT_WEBHOOK_ORIGIN_BYPASS_PATHS.has(pathname))
  ) {
    return NextResponse.next();
  }

  // Consolidate the www host on the configured canonical production origin.
  // This is limited to safe page navigations; API and framework requests retain
  // their existing routing and origin-protection behavior.
  // Prefer the proxy-controlled public host, but normalize common proxy header
  // formatting (whitespace, comma-separated forwarding chains, and ports). The
  // request Host is a fallback for direct requests where forwarding headers are absent.
  const forwardedPublicHost = request.headers.get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const requestHost = request.headers.get("host")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const publicRequestHost = (forwardedPublicHost || requestHost || request.nextUrl.hostname)
    .replace(/:\d+$/, "")
    .toLowerCase();
  if (
    process.env.NODE_ENV === "production" &&
    publicRequestHost === "www.kejetiaonlinemall.com" &&
    ["GET", "HEAD"].includes(request.method.toUpperCase()) &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/_next/")
  ) {
    const canonicalUrl = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      "https://kejetiaonlinemall.com",
    );
    return NextResponse.redirect(canonicalUrl, 308);
  }

  // Old bookmarks and links sometimes use Render's direct hostname. Redirect
  // browser page navigations to the public custom domain rather than showing a
  // confusing 403. This is deliberately limited to GET/HEAD page requests and
  // only when neither Worker verification nor its forwarded-host marker exists.
  // APIs, static assets, and requests that passed through the Worker keep their
  // existing origin-protection behavior.
  if (
    process.env.NODE_ENV === "production" &&
    request.nextUrl.hostname === "kejetia-market.onrender.com" &&
    ["GET", "HEAD"].includes(request.method.toUpperCase()) &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/_next/") &&
    !request.headers.has(ORIGIN_HEADER) &&
    !request.headers.has("x-forwarded-host")
  ) {
    const canonicalUrl = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      "https://kejetiaonlinemall.com",
    );
    return NextResponse.redirect(canonicalUrl, 308);
  }

  // Keep local development usable. In production, missing configuration fails
  // closed rather than silently disabling origin verification.
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  // Render preview access is available only when this running service identifies
  // itself as a PR preview through RENDER_EXTERNAL_HOSTNAME. A spoofed request Host
  // alone cannot enable the exception on the production Render service.
  const isDirectStagingRequest = isDirectPreviewRequest({
    requestHost: request.headers.get("host"),
    nextUrlHostname: request.nextUrl.hostname,
    renderExternalHostname: process.env.RENDER_EXTERNAL_HOSTNAME,
  });

  const expectedSecret = process.env.ORIGIN_VERIFY_SECRET;
  if (!isDirectStagingRequest) {
    if (!expectedSecret || expectedSecret.length < MIN_SECRET_LENGTH) {
      return NextResponse.json(
        { error: "Service temporarily unavailable." },
        { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } },
      );
    }

    const providedSecret = request.headers.get(ORIGIN_HEADER);
    if (!providedSecret || !(await matchesSecret(providedSecret, expectedSecret))) {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  // Reject cross-origin browser requests that can change state. This is an
  // additional CSRF defense alongside HttpOnly/SameSite session cookies. Do
  // not require Origin to exist: server-to-server webhooks commonly omit it.
  if (isUnsafeMethod(request.method) && !hasValidRequestOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin request rejected." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Apply a nonce-based Content Security Policy to application responses.
  // Next.js must receive the policy on the forwarded request so it can attach
  // the same nonce to its bootstrap scripts during server rendering.
  // Keep the policy on the response too so the browser enforces it.
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(Array.from(nonceBytes, (byte) => String.fromCharCode(byte)).join(""));
  const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline' https:",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https: wss:",
    "media-src 'self' data: blob: https:",
    "upgrade-insecure-requests"
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);


  // Maintenance gating runs only after origin and CSRF protections. Admin workspaces,
  // health checks, static assets, trusted cron tasks and payment webhooks stay available.
  if (!canBypassMaintenance(pathname) && await isMaintenanceActive()) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Kejetia Online Mall is temporarily undergoing maintenance. Please try again later.", maintenance: true },
        { status: 503, headers: { "Content-Security-Policy": contentSecurityPolicy, "Cache-Control": "no-store", "Retry-After": "60" } }
      );
    }
    const response = NextResponse.rewrite(new URL("/maintenance", request.url), {
      request: { headers: requestHeaders },
      status: 503,
    });
    response.headers.set("Content-Security-Policy", contentSecurityPolicy);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Retry-After", "60");
    return response;
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: ["/:path*"],
  runtime: "nodejs",
};
