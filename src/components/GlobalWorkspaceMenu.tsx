"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Menu, X, ShoppingBag, ShieldCheck, PackageCheck,
  Store, Sparkles, Headphones, Building2, Home, LayoutDashboard,
  WalletCards, Megaphone, Scale, LockKeyhole, ClipboardList
} from "lucide-react";

export default function GlobalWorkspaceMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [accessMode, setAccessMode] = useState<"checking" | "general" | "super-admin" | "staff">("checking");
  const [staffPermissions, setStaffPermissions] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    // The storefront has its own account UI. Avoid two session requests on the
    // homepage; administrative menus are only needed on internal routes.
    if (pathname === "/") return;
    let active = true;
    const isAdministrativeRoute = pathname.startsWith("/admin") || pathname.startsWith("/super-admin");
    // Public pages do not need privileged-session introspection on every render.
    // Resolve account mode only while the workspace menu is open, or when an
    // administrative route needs it to choose the correct navigation.
    if (!isAdministrativeRoute && !open) {
      setAccessMode("general");
      setStaffPermissions([]);
      return () => { active = false; };
    }
    async function resolveAccessMode() {
      try {
        const [privilegedResponse, standardResponse] = await Promise.all([
          fetch("/api/super-admin/auth/me", { cache: "no-store" }),
          fetch("/api/auth/me", { cache: "no-store" })
        ]);
        const privilegedData = privilegedResponse.ok ? await privilegedResponse.json().catch(() => ({})) : {};
        const standardData = standardResponse.ok ? await standardResponse.json().catch(() => ({})) : {};
        if (!active) return;
        if (privilegedData.authenticated === true) {
          setAccessMode("super-admin");
          return;
        }
        const account = standardData.user;
        if (account?.role === "staff") {
          setStaffPermissions(Array.isArray(account.staffPermissions) ? account.staffPermissions : []);
          setAccessMode("staff");
          return;
        }
        // Keep administrative route menus dashboard-only even if an expired or
        // legacy admin session cannot be resolved by the standard user endpoint.
        if (pathname.startsWith("/super-admin")) {
          setAccessMode("super-admin");
          return;
        }
        if (pathname.startsWith("/admin")) {
          setAccessMode("staff");
          return;
        }
        setAccessMode("general");
      } catch {
        if (!active) return;
        if (pathname.startsWith("/super-admin")) setAccessMode("super-admin");
        else if (pathname.startsWith("/admin")) setAccessMode("staff");
        else setAccessMode("general");
      }
    }
    void resolveAccessMode();
    return () => { active = false; };
  }, [pathname, open]);

  // The storefront has its own hamburger in the header; use this one on internal routes.
  if (pathname === "/") return null;

  const brandHref = accessMode === "super-admin" || pathname.startsWith("/super-admin")
    ? "/super-admin"
    : accessMode === "staff" || pathname.startsWith("/admin")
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
    { id: "super-admin-advertising", href: "/admin/advertising", label: "Advertising review", icon: Megaphone },
    { id: "super-admin-disputes", href: "/super-admin/disputes", label: "Order disputes", icon: Scale },
    { id: "super-admin-step-up", href: "/super-admin/step-up", label: "Verify sensitive actions", icon: LockKeyhole },
    { id: "super-admin-sellers", href: "/admin/accounts", label: "Seller applications", icon: Store },
    { id: "super-admin-orders", href: "/admin/orders", label: "Orders", icon: PackageCheck },
    { id: "super-admin-audit-logs", href: "/admin/audit-logs", label: "Audit & security", icon: ClipboardList }
  ];
  const staffItems = [
    { id: "staff-home", href: "/admin", label: "Home", icon: Home },
    ...(staffPermissions.includes("advertising:review") ? [{ id: "staff-advertising", href: "/admin/advertising", label: "Advertising review", icon: Megaphone }] : []),
    ...(staffPermissions.includes("orders:read") ? [{ id: "staff-orders", href: "/admin/orders", label: "Orders & fulfilment", icon: PackageCheck }] : []),
    ...(staffPermissions.includes("products:read") ? [{ id: "staff-products", href: "/admin/products", label: "Products & inventory", icon: Store }] : []),
    ...(staffPermissions.includes("settings:read") ? [{ id: "staff-settings", href: "/admin/settings", label: "Platform settings", icon: LockKeyhole }] : []),
    ...(staffPermissions.includes("finance:read") ? [{ id: "staff-finance", href: "/admin/finance", label: "Marketplace finance", icon: WalletCards }] : []),
    ...(staffPermissions.includes("audit:read") ? [{ id: "staff-audit-logs", href: "/admin/audit-logs", label: "Audit & security", icon: ClipboardList }] : [])
  ];
  return (
    <div ref={root} className="global-workspace">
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
      <div className="global-workspace-brand-stack">
        <Link href={brandHref} className="global-workspace-brand" aria-label={brandLabel}>
          <Image src="/kejetia-logo-square-512.png" alt="" aria-hidden="true" width={40} height={40} sizes="40px" quality={75} priority className="global-workspace-favicon" />
          <span className="global-workspace-brand-copy">
            <span className="global-workspace-wordmark"><span>KEJETIA</span> <b>MARKET</b></span>
            <span className="global-workspace-tagline">ONLINE SHOPPING MALL</span>
          </span>
        </Link>
      </div>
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
        </nav>
      )}
    </div>
  );
}
