// The first slot of the mobile bar is the workspace menu button, not a page.
export const MOBILE_MENU_EVENT = "kejetia:open-workspace-menu";
export const MOBILE_DESTINATIONS = [
  { href: "/mobile/categories", label: "Categories", icon: "categories" },
  { href: "/?saved=1", label: "Wishlist", icon: "wishlist" },
  { href: "/mobile/messages", label: "Messages", icon: "messages" },
  { href: "/?notifications=1", label: "Notifications", icon: "notifications" },
];
export function isMobileDestinationActive(pathname, href) {
  return pathname === href || pathname.startsWith(href + "/");
}
export function nextMobileSlide(index, direction) { return ((index + direction) % 3 + 3) % 3; }
// Phones get the mobile storefront; tablets and computers keep their own layouts.
export function isPhoneUserAgent(userAgent) {
  const ua = String(userAgent || "");
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua)) return false;
  if (/iPhone|iPod|Windows Phone|IEMobile|BlackBerry|BB10|Opera Mini/i.test(ua)) return true;
  if (/Android/i.test(ua)) return /Mobile/i.test(ua);
  return /Mobile/i.test(ua) && !/Macintosh|Windows NT|X11/i.test(ua);
}
