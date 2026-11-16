import { NextRequest, NextResponse } from "next/server";
import { getDirectPreviewHostname, isDirectPreviewRequest } from "@/lib/origin-staging-host.mjs";

const ORIGIN_HEADER = "x-kejetia-origin-verify";
const MIN_SECRET_LENGTH = 32;
// Only the hostname Render assigns to this running PR-preview service can qualify
// for the direct-preview exception. Production's Render hostname never matches.
const directPreviewHost = getDirectPreviewHostname(process.env.RENDER_EXTERNAL_HOSTNAME);

// These exact POST endpoints enforce CRON_SECRET with a timing-safe Bearer
// comparison before any database work. They may be called directly by GitHub
// Actions so scheduled jobs do not depend on the public Cloudflare Worker path.
// Never replace this allowlist with a broad /api/cron prefix.
const CRON_ORIGIN_BYPASS_PATHS = new Set([
  "/api/cron/expire-unpaid-orders",
  "/api/cron/retry-order-emails",
  "/api/cron/auto-confirm-delivery",
  "/api/cron/purge-scheduled-account-deletions",
  "/api/cron/analytics-reports",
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

  // Only POST requests to the five explicitly reviewed cron handlers bypass
  // origin verification. Each handler must validate CRON_SECRET before side
  // effects; an unauthenticated direct-origin request must receive HTTP 401.
  if (request.method.toUpperCase() === "POST" && CRON_ORIGIN_BYPASS_PATHS.has(pathname)) {
    return NextResponse.next();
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

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: ["/:path*"],
};
