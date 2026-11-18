"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Menu, X, ShoppingBag, ShieldCheck, PackageCheck, Languages, Fingerprint,
  Store, Sparkles, Headphones, Building2, Home, LayoutDashboard,
  WalletCards, Megaphone, Scale, LockKeyhole, KeyRound, ClipboardList, Package, Settings, Activity, ReceiptText
} from "lucide-react";

type AccessMode = "checking" | "general" | "super-admin" | "staff";

export default function GlobalWorkspaceMenu(props: { accessMode: AccessMode; staffPermissions: string[] }) {
  const pathname = usePathname();
  const { accessMode, staffPermissions } = props;
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<"en" | "tw" | "fr">("en");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const applyLanguage = (value: unknown) => {
      if (active && (value === "en" || value === "tw" || value === "fr")) setLanguage(value);
    };
    const onLanguageChange = (event: Event) => applyLanguage((event as CustomEvent<unknown>).detail);
    window.addEventListener("kejetia:language-change", onLanguageChange);

    fetch("/api/auth/me", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        const saved = data?.authenticated === true ? data.user?.settings?.language : undefined;
        if (saved === "en" || saved === "tw" || saved === "fr") {
          setLanguage(saved);
          return;
        }
        try {
          const local = window.localStorage.getItem("kejetia-language");
          if (local === "en" || local === "tw" || local === "fr") setLanguage(local);
        } catch {}
      })
      .catch(() => {
        try {
          const local = window.localStorage.getItem("kejetia-language");
          if (local === "en" || local === "tw" || local === "fr") setLanguage(local);
        } catch {}
      });

    return () => {
      active = false;
      window.removeEventListener("kejetia:language-change", onLanguageChange);
    };
  }, []);

  function changeLanguage(value: string) {
    if (value !== "en" && value !== "tw" && value !== "fr") return;
    setLanguage(value);
    try { window.localStorage.setItem("kejetia-language", value); } catch {}
    document.documentElement.lang = value === "tw" ? "tw-GH" : value;
    window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: value }));
  }

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);


  // The storefront has its own hamburger in the header; use this one on internal routes.
  if (pathname === "/") return null;

  // Do not infer privileged navigation from the current pathname.
  const brandHref = accessMode === "super-admin"
    ? "/super-admin"
    : accessMode === "staff"
      ? "/admin"
      : "/";
  const brandLabel = brandHref === "/super-admin"
    ? "Super Admin dashboard home"
    : brandHref === "/admin"
      ? "Admin dashboard home"
      : "Kejetia Market Online Shopping Mall home";

  const close = () => setOpen(false);
  const superAdminItems = [
    { id: "super-admin-home", href: "/super-admin", label: "Home", icon: Home },
    { id: "super-admin-overview", href: "/super-admin", label: "Dashboard overview", icon: LayoutDashboard },
    { id: "super-admin-staff", href: "/admin/staff", label: "Accounts & staff", icon: ShieldCheck },
    { id: "super-admin-finance", href: "/admin/finance", label: "Marketplace finance", icon: WalletCards },
    { id: "super-admin-reconciliation", href: "/admin/reconciliation", label: "Seller reconciliation", icon: ReceiptText },
    { id: "super-admin-advertising", href: "/admin/advertising", label: "Advertising review", icon: Megaphone },
    { id: "super-admin-disputes", href: "/super-admin/disputes", label: "Order disputes", icon: Scale },
    { id: "super-admin-step-up", href: "/super-admin/step-up", label: "Password & authenticator verification", icon: LockKeyhole },
    { id: "super-admin-sellers", href: "/admin/accounts", label: "Seller applications", icon: Store },
    { id: "super-admin-products", href: "/admin/products", label: "Products & inventory", icon: Package },
    { id: "super-admin-orders", href: "/admin/orders", label: "Orders & fulfilment", icon: PackageCheck },
    { id: "super-admin-settings", href: "/admin/settings", label: "Platform settings", icon: Settings },
    { id: "super-admin-health", href: "/super-admin/system-health", label: "System health", icon: Activity },
    { id: "super-admin-audit-logs", href: "/admin/audit-logs", label: "Audit & security", icon: ClipboardList }
  ];
  const staffItems = [
    { id: "staff-home", href: "/admin", label: "Home", icon: Home },
    ...(staffPermissions.includes("advertising:review") ? [{ id: "staff-advertising", href: "/admin/advertising", label: "Advertising review", icon: Megaphone }] : [])
  ];
  return (
    <div ref={root} className="global-workspace">
      <div className="global-workspace-menu-anchor">
      <button
        type="button"
        className="global-workspace-toggle"
        aria-label={open ? "Close workspace menu" : "Open workspace menu"}
        aria-expanded={open}
        aria-controls="global-workspace-panel"
        onClick={() => setOpen(value => !value)}
      >
        <Menu size={24} strokeWidth={2.2} />
      </button>
      {open && (
        <nav id="global-workspace-panel" className="global-workspace-panel" aria-label={accessMode === "super-admin" || accessMode === "staff" ? "Administrative dashboard menu" : "Kejetia workspace"}>
          <div className="global-workspace-heading">
            <span>{accessMode === "super-admin" ? "SUPER ADMIN DASHBOARD" : accessMode === "staff" ? "ADMIN DASHBOARD" : "KEJETIA WORKSPACE"}</span>
            <button type="button" aria-label="Close workspace menu" onClick={close}><X size={17} /></button>
          </div>
          {accessMode === "checking" ? (
            <p role="status" style={{ padding: "10px 14px", margin: 0 }}>Checking account access…</p>
          ) : accessMode === "super-admin" ? (
            superAdminItems.map(item => {
              const Icon = item.icon;
              return <Link href={item.href} key={item.id} onClick={close}><Icon size={17} /> {item.label}</Link>;
            })
          ) : accessMode === "staff" ? (
            staffItems.length ? staffItems.map(item => {
              const Icon = item.icon;
              return <Link href={item.href} key={item.id} onClick={close}><Icon size={17} /> {item.label}</Link>;
            }) : <p role="status" style={{ padding: "10px 14px", margin: 0 }}>No dashboard items are assigned to this staff account.</p>
          ) : (
            <>
              <Link href="/" onClick={close}><Home size={17} /> Home</Link>
              <Link href="/advertise" onClick={close}><Building2 size={17} /> Company account</Link>
              <Link href="/seller" onClick={close}><Store size={17} /> Seller account</Link>
              <Link href="/workspace" onClick={close}><ShoppingBag size={17} /> Workspace overview</Link>
              <Link href="/settings" onClick={close}><ShieldCheck size={17} /> Settings &amp; security</Link>
              <Link href="/orders" onClick={close}><PackageCheck size={17} /> Track my orders</Link>
              <Link href="/advertiser/signup" onClick={close}><Sparkles size={17} /> Advertise with us</Link>
              <Link href="/privacy" onClick={close}><ShieldCheck size={17} /> Privacy policy</Link>
              <Link href="/terms" onClick={close}><PackageCheck size={17} /> Terms &amp; conditions</Link>
              <Link href="/help" onClick={close}><Headphones size={17} /> Help centre &amp; support</Link>
            </>
          )}
          <div className="global-workspace-settings">
            <label><Languages size={17} /><span>Language</span><select aria-label="Workspace language" value={language} onChange={event => changeLanguage(event.target.value)}><option value="en">English</option><option value="tw">Asante Twi</option><option value="fr">Français</option></select></label>
            <Link href="/settings/language" onClick={close}><Languages size={17} /> Language preferences</Link>
            {accessMode === "super-admin" ? (
              <Link href="/settings/app-lock" onClick={close}><Fingerprint size={17} /> Device app lock</Link>
            ) : (
              <>
                <Link href="/settings/security" onClick={close}><LockKeyhole size={17} /> Password &amp; sign-in security</Link>
                <Link href="/settings/mfa" onClick={close}><ShieldCheck size={17} /> Account authenticator MFA</Link>
                <Link href="/settings/app-lock" onClick={close}><Fingerprint size={17} /> Device authenticator &amp; app lock</Link>
                <Link href="/forgot-password" onClick={close}><KeyRound size={17} /> Password recovery</Link>
              </>
            )}
          </div>
        </nav>
      )}
      </div>
      <div className="global-workspace-brand-stack">
        <Link href={brandHref} className="global-workspace-brand" aria-label={brandLabel}>
          <Image src="/kejetia-logo-square-512.png" alt="" aria-hidden="true" width={40} height={40} sizes="40px" quality={75} unoptimized priority className="global-workspace-favicon" />
          <span className="global-workspace-brand-copy">
            <span className="global-workspace-wordmark"><span>KEJETIA</span> <b>MARKET</b></span>
            <span className="global-workspace-tagline">ONLINE SHOPPING MALL</span>
          </span>
        </Link>
      </div>

    </div>
  );
}
