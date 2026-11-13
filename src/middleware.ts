import { NextRequest, NextResponse } from "next/server";

const ORIGIN_HEADER = "x-kejetia-origin-verify";
const MIN_SECRET_LENGTH = 32;

// Direct access is intentionally permitted only for this isolated PR #371 staging
// service. Keep the service ID and branch exact so production cannot match this bypass.
const STAGING_ORIGIN_BYPASS_SERVICE_ID = "srv-dbr3snojo6nc73elboo0";
const STAGING_ORIGIN_BYPASS_BRANCH = "fix/fail-closed-preview-db-isolation";

function isDedicatedPr371StagingService() {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.RENDER_SERVICE_ID === STAGING_ORIGIN_BYPASS_SERVICE_ID &&
    process.env.RENDER_GIT_BRANCH === STAGING_ORIGIN_BYPASS_BRANCH
  );
}

// These exact POST endpoints enforce CRON_SECRET with a timing-safe Bearer
// comparison before any database work. They may be called directly by GitHub
// Actions so scheduled jobs do not depend on the public Cloudflare Worker path.
// Never replace this allowlist with a broad /api/cron prefix.
const CRON_ORIGIN_BYPASS_PATHS = new Set([
  "/api/cron/expire-unpaid-orders",
  "/api/cron/retry-order-emails",
  "/api/cron/auto-confirm-delivery",
  "/api/cron/purge-scheduled-account-deletions",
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

const PUBLIC_ORIGIN_HOSTS = new Set([
  "kejetiaonlinemall.com",
  "www.kejetiaonlinemall.com",
]);

function hasValidRequestOrigin(request: NextRequest) {
  // The Cloudflare Worker forwards requests to Render's internal .onrender.com
  // hostname. Comparing Origin to request.nextUrl.origin therefore rejects
  // legitimate browser writes. The Worker overwrites x-forwarded-host/proto
  // and injects the verification secret; after that secret is validated below,
  // these forwarded values identify the public origin that reached the Worker.
  //
  // Restrict the forwarded host to the two configured public domains and HTTPS
  // so this does not become a permissive host-header or origin-validation bypass.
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
    // Preserve local/direct same-origin behavior where trusted proxy headers
    // are absent. Production browser requests should normally use the Worker.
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

  // Only POST requests to the four explicitly reviewed cron handlers bypass
  // origin verification. Each handler must validate CRON_SECRET before side
  // effects; an unauthenticated direct-origin request must receive HTTP 401.
  if (request.method.toUpperCase() === "POST" && CRON_ORIGIN_BYPASS_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // The dedicated PR #371 staging service is accessed directly for QA, not through
  // the production Cloudflare Worker. Bypass origin verification only for that
  // exact service and branch; production and all other services remain protected.
  if (isDedicatedPr371StagingService()) {
    return NextResponse.next();
  }

  // Keep local development usable. In production, missing configuration fails
  // closed rather than silently disabling origin verification.
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  const expectedSecret = process.env.ORIGIN_VERIFY_SECRET;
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
  // the same nonce to framework/bootstrap scripts during server rendering.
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
