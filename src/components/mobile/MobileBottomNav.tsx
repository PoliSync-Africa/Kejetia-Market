"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, LayoutGrid, PlusSquare, MessageCircle, UserRound } from "lucide-react";
import { MOBILE_DESTINATIONS, MOBILE_MENU_EVENT, isMobileDestinationActive } from "@/lib/mobile-navigation.mjs";
const icons = { categories: LayoutGrid, sell: PlusSquare, messages: MessageCircle, account: UserRound };
export default function MobileBottomNav() {
  const pathname = usePathname() ?? "";
  return <nav className="kj-mobile-bottom-nav" aria-label="Mobile main navigation"><ul>
    {/* The menu holds Home and every other section; it opens the existing workspace menu. */}
    <li><button type="button" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new CustomEvent(MOBILE_MENU_EVENT))}><Menu size={20} aria-hidden="true" /><span>Menu</span></button></li>
    {MOBILE_DESTINATIONS.map(item => {
      const Icon = icons[item.icon as keyof typeof icons];
      const active = isMobileDestinationActive(pathname, item.href);
      return <li key={item.href}><Link href={item.href} aria-current={active ? "page" : undefined}><Icon size={20} aria-hidden="true" /><span>{item.label}</span></Link></li>;
    })}
  </ul></nav>;
}
