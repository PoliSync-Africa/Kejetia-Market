"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu, X, UserRound, ShoppingBag, ShieldCheck, PackageCheck,
  Store, Sparkles, Headphones, Building2, Home
} from "lucide-react";

export default function GlobalWorkspaceMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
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

  // The storefront has its own hamburger in the header; use this one on internal routes.
  if (pathname === "/") return null;

  const close = () => setOpen(false);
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
      {open && (
        <nav id="global-workspace-panel" className="global-workspace-panel" aria-label="Kejetia workspace">
          <div className="global-workspace-heading">
            <span>KEJETIA WORKSPACE</span>
            <button type="button" aria-label="Close workspace menu" onClick={close}><X size={17} /></button>
          </div>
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
        </nav>
      )}
    </div>
  );
}
