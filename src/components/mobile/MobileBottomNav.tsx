"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, LayoutGrid, PlusSquare, MessageCircle, UserRound } from "lucide-react";
import { MOBILE_DESTINATIONS, isMobileDestinationActive } from "@/lib/mobile-navigation.mjs";
const icons = { home: House, categories: LayoutGrid, sell: PlusSquare, messages: MessageCircle, account: UserRound };
export default function MobileBottomNav() {
  const pathname = usePathname();
  return <nav className="kj-mobile-bottom-nav" aria-label="Mobile main navigation"><ul>{MOBILE_DESTINATIONS.map(item => {
    const Icon = icons[item.icon as keyof typeof icons];
    const active = isMobileDestinationActive(pathname, item.href);
    return <li key={item.href}><Link href={item.href} aria-current={active ? "page" : undefined}><Icon size={20} aria-hidden="true" /><span>{item.label}</span></Link></li>;
  })}</ul></nav>;
}
