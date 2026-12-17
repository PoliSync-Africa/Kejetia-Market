"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, LayoutGrid, Heart, MessageCircle, Bell } from "lucide-react";
import { MOBILE_DESTINATIONS, MOBILE_MENU_EVENT, isMobileDestinationActive } from "@/lib/mobile-navigation.mjs";
const icons = { categories: LayoutGrid, wishlist: Heart, messages: MessageCircle, notifications: Bell };
type Counts = { wishlist?: number; messages?: number; notifications?: number };
type Props = { counts?: Counts; onWishlist?: () => void; onNotifications?: () => void };
const badgeNoun = { wishlist: "saved", messages: "unread", notifications: "unread" };
export default function MobileBottomNav({ counts = {}, onWishlist, onNotifications }: Props) {
  const pathname = usePathname() ?? "";
  // On the homepage Wishlist and Notifications open their existing panels; elsewhere they link to them.
  const actions: Record<string, (() => void) | undefined> = { wishlist: onWishlist, notifications: onNotifications };
  return <nav className="kj-mobile-bottom-nav" aria-label="Mobile main navigation"><ul>
    {/* The menu holds Home and every other section; it opens the existing workspace menu. */}
    <li><button type="button" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new CustomEvent(MOBILE_MENU_EVENT))}><Menu size={20} aria-hidden="true" /><span>Menu</span></button></li>
    {MOBILE_DESTINATIONS.map(item => {
      const Icon = icons[item.icon as keyof typeof icons];
      const count = counts[item.icon as keyof Counts] ?? 0;
      const label = count > 0 ? `${item.label}, ${count} ${badgeNoun[item.icon as keyof typeof badgeNoun]}` : item.label;
      const content = <><span className="kj-mobile-nav-icon"><Icon size={20} aria-hidden="true" />{count > 0 && <i className="kj-mobile-nav-badge" aria-hidden="true">{count > 99 ? "99+" : count}</i>}</span><span>{item.label}</span></>;
      const action = actions[item.icon];
      if (action) return <li key={item.href}><button type="button" aria-label={label} onClick={action}>{content}</button></li>;
      const active = isMobileDestinationActive(pathname, item.href);
      return <li key={item.href}><Link href={item.href} aria-label={label} aria-current={active ? "page" : undefined}>{content}</Link></li>;
    })}
  </ul></nav>;
}
