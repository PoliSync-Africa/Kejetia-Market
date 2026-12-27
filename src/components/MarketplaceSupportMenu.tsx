"use client";
import Link from "next/link";
import { Headphones, PackageCheck, ShieldCheck } from "lucide-react";
import WhatsAppIcon from "@/components/WhatsAppIcon";

type Props = {
  onSelect: () => void;
};

const ITEMS = [
  { label: "Support centre", detail: "Account and shopping help", href: "/help", icon: "headphones" },
  { label: "Kejetia AI Chat Bot", detail: "Ask questions and get guided help", href: "/support/ai", icon: "ai" },
  { label: "Chat on WhatsApp", detail: "Get help through WhatsApp", href: "https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support", external: true, icon: "whatsapp" },
  { label: "Email support", detail: "Email our customer care team", href: "mailto:support@kejetiaonlinemall.com", external: true, icon: "headphones" },
  { label: "Safety centre", detail: "Shop safely and avoid scams", href: "/legal/support-policy", icon: "shield" },
  { label: "Purchase guidance", detail: "Learn about buying, returns, and dispute resolution", href: "/legal/support-policy", icon: "package" },
] as const;

function renderIcon(kind: (typeof ITEMS)[number]["icon"]) {
  if (kind === "ai") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="kejetia-ai-sparkle-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="42%" stopColor="#A142F4" />
            <stop offset="72%" stopColor="#EA4335" />
            <stop offset="100%" stopColor="#FBBC04" />
          </linearGradient>
        </defs>
        <path d="M12 1.5C13.7 7.2 16.8 10.3 22.5 12C16.8 13.7 13.7 16.8 12 22.5C10.3 16.8 7.2 13.7 1.5 12C7.2 10.3 10.3 7.2 12 1.5Z" fill="url(#kejetia-ai-sparkle-gradient)" />
      </svg>
    );
  }
  if (kind === "whatsapp") return <WhatsAppIcon size={16} />;
  if (kind === "shield") return <ShieldCheck size={16} />;
  if (kind === "package") return <PackageCheck size={16} />;
  return <Headphones size={16} />;
}

/**
 * Shared customer support dropdown rendered in both the Shopping Mall and Jobs headers.
 */
export default function MarketplaceSupportMenu({ onSelect }: Props) {
  const rowStyle = {
    display: "flex",
    alignItems: "center",
    gap: "9px",
    width: "100%",
    minHeight: "38px",
    padding: "6px 8px",
    borderRadius: "5px",
    color: "#30343a",
    textDecoration: "none" as const,
    fontWeight: 400,
  };
  return (
    <div
      role="menu"
      aria-label="Kejetia customer support"
      className="kejetia-support-dropdown"
      style={{
        position: "absolute",
        zIndex: 1200,
        top: "calc(100% + 8px)",
        right: 0,
        width: "min(292px, calc(100vw - 24px))",
        padding: "0 6px 6px",
        border: "1px solid #e5e7eb",
        borderRadius: "7px",
        background: "#fff",
        color: "#252525",
        boxShadow: "0 10px 28px rgba(0,0,0,.16)",
        overflow: "hidden",
      }}
    >
      <div style={{ margin: "0 -6px 5px", padding: "8px 11px", background: "#F36F21", color: "#202124", fontSize: "12px", fontWeight: 500, lineHeight: 1.3 }}>Customer support</div>
      {ITEMS.map((item) => {
        const copy = (
          <span style={{ display: "flex", flexDirection: "column", gap: "2px", textAlign: "left", minWidth: 0 }}>
            <span style={{ fontSize: "12px", fontWeight: 400, lineHeight: 1.25 }}>{item.label}</span>
            <small style={{ fontSize: "10px", fontWeight: 400, lineHeight: 1.25, color: "#737b85" }}>{item.detail}</small>
          </span>
        );
        if ("external" in item && item.external) {
          return (
            <a
              key={item.label}
              role="menuitem"
              href={item.href}
              target={item.href.startsWith("https://") ? "_blank" : undefined}
              rel={item.href.startsWith("https://") ? "noreferrer" : undefined}
              style={rowStyle}
              onClick={onSelect}
            >
              <span style={{ display: "inline-flex", color: "#59616b", flex: "0 0 auto" }}>{renderIcon(item.icon)}</span>
              {copy}
            </a>
          );
        }
        return (
          <Link key={item.label} role="menuitem" href={item.href} style={rowStyle} onClick={onSelect}>
            <span style={{ display: "inline-flex", color: "#59616b", flex: "0 0 auto" }}>{renderIcon(item.icon)}</span>
            {copy}
          </Link>
        );
      })}
    </div>
  );
}
