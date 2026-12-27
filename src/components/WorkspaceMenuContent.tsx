"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, UserRound, Heart, PackageCheck, LogIn, Megaphone,
  ShieldCheck, FileText, Cookie, Settings, Globe, LockKeyhole,
  Accessibility, CircleHelp, Sparkles, MessageCircle, BriefcaseBusiness, Store
} from "lucide-react";

type WorkspaceMenuContentProps = { onNavigate?: () => void };

export default function WorkspaceMenuContent({ onNavigate }: WorkspaceMenuContentProps) {
  const pathname = usePathname() ?? "/";
  const isJobsArea = pathname === "/jobs" || pathname.startsWith("/jobs/");
  const marketplaceDestination = isJobsArea
    ? { label: "Shopping Mall", href: "/", icon: Store }
    : { label: "Find Jobs", href: "/jobs#jobs-listings", icon: BriefcaseBusiness };

  const groups = [
    { title: "Marketplace", items: [
      { label: "Home", href: "/", icon: Home },
      marketplaceDestination,
    ]},
    { title: "My Account", items: [
      { label: "Account details", href: "/account", icon: UserRound },
      { label: "Saved items", href: "/?saved=1", icon: Heart },
      { label: "Track my orders", href: "/orders", icon: PackageCheck },
      { label: "Sign in or register", href: "/account", icon: LogIn },
    ]},
    { title: "Help & Support", items: [
      { label: "Help centre", href: "/help", icon: CircleHelp },
      { label: "Kejetia AI chat", href: "/support/ai", icon: Sparkles },
      { label: "Chat on WhatsApp", href: "https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support", icon: MessageCircle },
      { label: "Complaints & reports", href: "/account/complaints", icon: ShieldCheck },
      { label: "Safety centre", href: "/legal/support-policy", icon: ShieldCheck },
    ]},
    // Ads are managed from the same buyer or vendor login; there is no separate business sign-up.
    { title: "Ads & promotions", items: [
      { label: "Create and manage ads", href: "/advertise", icon: Megaphone },
    ]},
    { title: "Privacy & Security", items: [
      { label: "Privacy policy", href: "/privacy", icon: FileText },
      { label: "Data & security", href: "/settings/security", icon: ShieldCheck },
      { label: "Cookie preferences", href: "/cookies", icon: Cookie },
      { label: "Your data rights", href: "/privacy", icon: ShieldCheck },
    ]},
    { title: "Settings & Accessibility", items: [
      { label: "General settings", href: "/settings", icon: Settings },
      { label: "Language preferences", href: "/settings/language", icon: Globe },
      { label: "Password & sign-in security", href: "/settings/security", icon: LockKeyhole },
      { label: "Device app lock", href: "/settings/app-lock", icon: LockKeyhole },
      { label: "Display & accessibility", href: "/settings/display-accessibility", icon: Accessibility },
    ]},
  ];

  return (
    <div className="workspace-menu-content" aria-label="Workspace features">
      {groups.map(group => (
        <section className="workspace-menu-category" key={group.title} aria-label={group.title}>
          <h3>{group.title}</h3>
          <div className="workspace-menu-category-items">
            {group.items.map(item => {
              const Icon = item.icon;
              return (
                <Link href={item.href} key={item.label} onClick={onNavigate}>
                  <Icon size={16} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
