/**
 * Older installed PWAs and browser shortcuts can retain this legacy icon URL.
 * Redirect them to the current official square logo rather than returning 404.
 */
export function GET(): Response {
  return new Response(null, {
    status: 308,
    headers: {
      Location: "/kejetia-logo-square-512.png",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
