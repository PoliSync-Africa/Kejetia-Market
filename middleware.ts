import { NextRequest, NextResponse } from "next/server";

const ORIGIN_HEADER = "x-kejetia-origin-verify";
const MIN_SECRET_LENGTH = 32;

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

  // Apply a nonce-based Content Security Policy to application responses.
  // Next.js reads x-nonce from the forwarded request and attaches it to its
  // generated scripts, allowing inline framework bootstrapping without
  // enabling arbitrary inline JavaScript.
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(Array.from(nonceBytes, (byte) => String.fromCharCode(byte)).join(""));
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self' https:",
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https:`,
      "style-src 'self' 'unsafe-inline' https:",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https: wss:",
      "media-src 'self' data: blob: https:",
      "upgrade-insecure-requests"
    ].join("; ")
  );
  return response;
}

export const config = {
  matcher: ["/:path*"],
};
