import { NextRequest, NextResponse } from "next/server";

const ORIGIN_HEADER = "x-kejetia-origin-verify";
const MIN_SECRET_LENGTH = 32;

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

function isExplicitNonProductionRenderBranch() {
  const serviceId = process.env.RENDER_SERVICE_ID?.trim() || "";
  const branch = process.env.RENDER_GIT_BRANCH?.trim() || "";
  return Boolean(serviceId) && Boolean(branch) && branch !== "main";
}

function hasValidDirectPreviewOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  const host = request.nextUrl.host.toLowerCase();
  if (!host.endsWith(".onrender.com")) return false;

  const forwardedHost = request.headers.get("x-forwarded-host")?.toLowerCase();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.toLowerCase();
  if (forwardedHost && forwardedHost !== host) return false;
  if (forwardedProto && forwardedProto !== "https") return false;

  const expectedOrigin = forwardedProto === "https" ? `https://${host}` : request.nextUrl.origin;
  try {
    return new URL(origin).origin === expectedOrigin;
  } catch {
    return false;
  }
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
    const renderServiceId = process.env.RENDER_SERVICE_ID?.trim() || "";
    const renderGitBranch = process.env.RENDER_GIT_BRANCH?.trim() || "";
    const isSameServicePreviewHost =
      Boolean(renderServiceId) &&
      Boolean(renderGitBranch) &&
      renderGitBranch !== "main" &&
      Boolean(forwardedHost) &&
      forwardedHost === request.nextUrl.host.toLowerCase() &&
      forwardedHost.endsWith(".onrender.com");
    if (
      !forwardedHost ||
      forwardedProto !== "https" ||
      (!PUBLIC_ORIGIN_HOSTS.has(forwardedHost) && !isSameServicePreviewHost)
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

  // Keep local development usable. In production, missing configuration fails
  // closed rather than silently disabling origin verification.
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  const expectedSecret = process.env.ORIGIN_VERIFY_SECRET;
  const secretConfigured = Boolean(expectedSecret && expectedSecret.length >= MIN_SECRET_LENGTH);
  const previewBypassAllowed =
    process.env.NODE_ENV === "production" && isExplicitNonProductionRenderBranch();
  const providedSecret = request.headers.get(ORIGIN_HEADER);

  if (!secretConfigured && !previewBypassAllowed) {
    return NextResponse.json(
      { error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } },
    );
  }

  if (providedSecret) {
    if (!secretConfigured || !(await matchesSecret(providedSecret, expectedSecret!))) {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  } else if (!previewBypassAllowed) {
    return NextResponse.json(
      { error: "Forbidden." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Direct access without the Worker-injected secret is permitted only on an
  // explicitly identified non-main Render preview, and unsafe methods must
  // carry an exact same-origin Origin for that preview host. Main production
  // continues to require the secret-injected Worker path.
  const validOrigin = !providedSecret && previewBypassAllowed
    ? !isUnsafeMethod(request.method) || hasValidDirectPreviewOrigin(request)
    : !isUnsafeMethod(request.method) || hasValidRequestOrigin(request);
  if (!validOrigin) {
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
