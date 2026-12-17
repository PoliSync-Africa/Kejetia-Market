import type { Metadata } from "next";
import type { ReactNode } from "react";
import MobileBottomNav from "@/components/mobile/MobileBottomNav";
import "./mobile.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mobile marketplace", description: "Browse Kejetia listings and use your existing account on the mobile marketplace.", robots: { index: false, follow: true } };
export default function MobileLayout({ children }: { children: ReactNode }) {
  return <div className="kj-mobile-shell"><a className="kj-mobile-skip" href="#mobile-content">Skip to mobile content</a><div id="mobile-content">{children}</div><MobileBottomNav /></div>;
}
