"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu, X, UserRound, ShoppingBag, ShieldCheck, PackageCheck,
  Store, Sparkles, Headphones
} from "lucide-react";

export default function GlobalWorkspaceMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // The storefront already includes this control inside its responsive header.
  if (pathname === "/") return null;

  const close = () => setOpen(false);
  return (
    <div className="global-workspace">
      <button
        type="button"
        className="global-workspace-toggle"
        aria-label={open ? "Close workspace menu" : "Open workspace menu"}
        aria-expanded={open}
        aria-controls="global-workspace-panel"
        onClick={() => setOpen(value => !value)}
      >
        {open ? <X size={21} /> : <Menu size={22} strokeWidth={2.2} />}
        <span>Workspace</span>
      </button>
      {open && (
        <nav id="global-workspace-panel" className="global-workspace-panel" aria-label="Kejetia workspace">
          <div className="global-workspace-heading">
            <span>KEJETIA WORKSPACE</span>
            <button type="button" aria-label="Close workspace menu" onClick={close}><X size={17} /></button>
          </div>
          <Link href="/account" onClick={close}><UserRound size={17} /> Profile &amp; account management</Link>
          <Link href="/workspace" onClick={close}><ShoppingBag size={17} /> Workspace overview</Link>
          <Link href="/settings" onClick={close}><ShieldCheck size={17} /> Settings &amp; security</Link>
          <Link href="/orders" onClick={close}><PackageCheck size={17} /> Track my orders</Link>
          <Link href="/seller" onClick={close}><Store size={17} /> Seller workspace</Link>
          <Link href="/advertiser/signup" onClick={close}><Sparkles size={17} /> Advertise with us</Link>
          <Link href="/privacy" onClick={close}><ShieldCheck size={17} /> Privacy policy</Link>
          <Link href="/terms" onClick={close}><PackageCheck size={17} /> Terms &amp; conditions</Link>
          <Link href="/help" onClick={close}><Headphones size={17} /> Help centre &amp; support</Link>
        </nav>
      )}
    </div>
  );
}
