const CACHE_NAME = "kejetia-static-v4";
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


// Keep lock-screen notifications brief and generic. Never display order details,
// account information, or security-sensitive text in a push notification.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const rawUrl = typeof data.url === "string" ? data.url : "/orders";
  const target = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/orders";
  event.waitUntil(self.registration.showNotification("Kejetia Online Mall", {
    body: "You have an update. Open the app to view it.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: "kejetia-order-update",
    data: { url: target },
    renotify: false
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data && typeof event.notification.data.url === "string"
    && event.notification.data.url.startsWith("/")
    && !event.notification.data.url.startsWith("//")
    ? event.notification.data.url
    : "/orders";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
