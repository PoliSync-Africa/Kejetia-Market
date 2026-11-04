const CACHE_NAME = "kejetia-static-v3";
const PRECACHE_URLS = ["/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("kejetia-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isCacheableStaticAsset(request, url) {
  if (request.method !== "GET" || url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  if (url.pathname.startsWith("/_next/image")) return false;
  if (url.pathname.startsWith("/_next/static/")) return true;
  return ["script", "style", "image", "font"].includes(request.destination)
    && !url.pathname.startsWith("/account")
    && !url.pathname.startsWith("/orders")
    && !url.pathname.startsWith("/checkout")
    && !url.pathname.startsWith("/seller")
    && !url.pathname.startsWith("/super-admin")
    && !url.pathname.startsWith("/admin")
    && !url.pathname.startsWith("/advertiser");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never intercept APIs, navigations, non-GET requests, or cross-origin traffic.
  // This keeps authenticated/private responses and live marketplace data out of caches.
  if (!isCacheableStaticAsset(request, url)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      const cacheControl = response.headers.get("Cache-Control") || "";
      if (
        response.ok &&
        response.type === "basic" &&
        !/private|no-store/i.test(cacheControl) &&
        !response.headers.has("Set-Cookie")
      ) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return (await cache.match(request)) || Response.error();
    }
  })());
});
