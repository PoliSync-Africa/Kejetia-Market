export const MOBILE_DESTINATIONS = [
  { href: "/mobile", label: "Home", icon: "home" },
  { href: "/mobile/categories", label: "Categories", icon: "categories" },
  { href: "/mobile/sell", label: "Sell", icon: "sell" },
  { href: "/mobile/messages", label: "Messages", icon: "messages" },
  { href: "/mobile/account", label: "Account", icon: "account" },
];
export function isMobileDestinationActive(pathname, href) {
  return href === "/mobile" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}
export function nextMobileSlide(index, direction) { return ((index + direction) % 3 + 3) % 3; }
