/**
 * Cloudflare Worker for kejetiaonlinemall.com and www.kejetiaonlinemall.com.
 *
 * Configure Worker secrets/variables:
 *   ORIGIN_URL=https://kejetia-market.onrender.com
 *   ORIGIN_VERIFY_SECRET=<same random secret stored in Render>
 *
 * Attach this Worker to both custom-domain routes before enabling
 * ORIGIN_VERIFY_SECRET enforcement in the production Render service.
 */
const originProxy = {
  async fetch(request, env) {
    if (!env.ORIGIN_URL || !env.ORIGIN_VERIFY_SECRET || env.ORIGIN_VERIFY_SECRET.length < 32) {
      return new Response("Origin proxy is not configured.", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }

    let origin;
    try {
      origin = new URL(env.ORIGIN_URL);
    } catch {
      return new Response("Origin proxy is misconfigured.", { status: 500 });
    }

    // Do not turn this Worker into an arbitrary proxy.
    if (
      origin.protocol !== "https:" ||
      !origin.hostname.endsWith(".onrender.com") ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    ) {
      return new Response("Origin proxy is misconfigured.", { status: 500 });
    }

    const incomingUrl = new URL(request.url);
    origin.pathname = incomingUrl.pathname;
    origin.search = incomingUrl.search;

    const headers = new Headers(request.headers);
    // Always overwrite any client-supplied value with the Worker secret.
    headers.set("x-kejetia-origin-verify", env.ORIGIN_VERIFY_SECRET);
    headers.set("x-forwarded-host", incomingUrl.host);
    headers.set("x-forwarded-proto", incomingUrl.protocol.slice(0, -1));
    headers.delete("host");

    const init = {
      method: request.method,
      headers,
      redirect: "manual",
    };

    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    return fetch(new Request(origin.toString(), init));
  },
};

export default originProxy;
