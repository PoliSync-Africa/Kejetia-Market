"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Heart, MessageCircle, UserRound } from "lucide-react";
import { MOBILE_DESTINATIONS, isMobileDestinationActive, mobileAccountLabel } from "@/lib/mobile-navigation.mjs";
const icons = { home: Home, categories: LayoutGrid, wishlist: Heart, messages: MessageCircle, account: UserRound };
type Counts = { wishlist?: number; messages?: number };
type Props = { counts?: Counts; signedIn?: boolean; onWishlist?: () => void; onAccount?: () => void };
const badgeNoun = { wishlist: "saved", messages: "unread" };
export default function MobileBottomNav({ counts = {}, signedIn, onWishlist, onAccount }: Props) {
  const pathname = usePathname() ?? "";
  // On the homepage Wishlist and Account open their existing panels; elsewhere they link to them.
  const actions: Record<string, (() => void) | undefined> = { wishlist: onWishlist, account: onAccount };
  return <nav className="kj-mobile-bottom-nav" aria-label="Mobile main navigation"><ul>
    {MOBILE_DESTINATIONS.map(item => {
      const Icon = icons[item.icon as keyof typeof icons];
      const count = counts[item.icon as keyof Counts] ?? 0;
      const text = item.icon === "account" ? mobileAccountLabel(signedIn) : item.label;
      const label = count > 0 ? `${text}, ${count} ${badgeNoun[item.icon as keyof typeof badgeNoun]}` : text;
      const content = <><span className="kj-mobile-nav-icon"><Icon size={20} aria-hidden="true" />{count > 0 && <i className="kj-mobile-nav-badge" aria-hidden="true">{count > 99 ? "99+" : count}</i>}</span><span>{text}</span></>;
      const action = actions[item.icon];
      if (action) return <li key={item.href}><button type="button" aria-label={label} onClick={action}>{content}</button></li>;
      const active = isMobileDestinationActive(pathname, item.href);
      return <li key={item.href}><Link href={item.href} aria-label={label} aria-current={active ? "page" : undefined}>{content}</Link></li>;
    })}
  </ul></nav>;
}
