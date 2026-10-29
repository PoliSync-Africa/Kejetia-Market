"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronDown, CircleUserRound, Store } from "lucide-react";

type User = { firstName?: string; legalFirstName?: string; profilePhotoUrl?: string | null; role?: string; sellerStatus?: string };
type Company = { _id?: string; businessName?: string; status?: string };

export default function AccountProfileSwitcher() {
  const [user, setUser] = useState<User | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/advertising/applications", { cache: "no-store" })
    ]).then(async ([me, apps]) => {
      if (!active || !me.ok) return;
      const meData = await me.json().catch(() => ({}));
      setUser(meData.user || null);
      if (apps.ok) {
        const appData = await apps.json().catch(() => ({}));
        if (active && Array.isArray(appData.items)) setCompanies(appData.items.filter((item: Company) => item && typeof item.businessName === "string"));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [pathname]);

  useEffect(() => {
    function close(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!user) return null;
  const onCompanyArea = pathname.startsWith("/advertise");
  const onSellerArea = pathname.startsWith("/seller");
  const activeLabel = onCompanyArea ? "Company profile" : onSellerArea ? "Seller profile" : "Personal profile";

  return (
    <div ref={root} className="account-profile-switcher">
      <button type="button" className="account-profile-trigger" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(value => !value)}>
        {onCompanyArea ? <Building2 size={17} /> : onSellerArea ? <Store size={17} /> : <CircleUserRound size={17} />}
        <span><small>Active profile</small><strong>{activeLabel}</strong></span>
        <ChevronDown size={16} />
      </button>
      {open && <div className="account-profile-menu" role="menu" aria-label="Switch account profile">
        <p className="account-profile-menu-title">Switch to</p>
        <Link role="menuitem" href="/" onClick={() => setOpen(false)} className={!onCompanyArea && !onSellerArea ? "is-active" : ""}>
          <CircleUserRound size={19} /><strong>Personal Account</strong>
          {!onCompanyArea && !onSellerArea && <span className="profile-selected">Current</span>}
        </Link>
        <Link role="menuitem" href={companies.length > 0 ? "/advertise" : "/advertiser/signup"} onClick={() => setOpen(false)} className={onCompanyArea ? "is-active" : ""}>
          <Building2 size={19} /><strong>Company Account</strong>
          {onCompanyArea && <span className="profile-selected">Current</span>}
        </Link>
        <Link role="menuitem" href="/seller" onClick={() => setOpen(false)} className={onSellerArea ? "is-active" : ""}>
          <Store size={19} /><strong>Seller Account</strong>
          {onSellerArea && <span className="profile-selected">Current</span>}
        </Link>
      </div>}
      <style jsx>{`
        .account-profile-switcher{position:relative;z-index:70;display:inline-flex;vertical-align:middle;font-family:inherit}.profile-avatar{width:32px;height:32px;object-fit:cover;border-radius:50%;border:1px solid #e6e1d8}
        .account-profile-trigger{display:flex;align-items:center;gap:9px;border:0;border-radius:12px;background:transparent;color:#202820;padding:6px 8px;box-shadow:none;cursor:pointer;transition:background .15s}.account-profile-trigger:hover,.account-profile-trigger:focus-visible{background:#fff3e8;outline:2px solid #ed7b2040}
        
        .account-profile-trigger span,.account-profile-menu a span{display:flex;flex-direction:column;text-align:left;gap:2px}
        .account-profile-trigger small,.account-profile-menu small{font-size:11px;color:#737373;font-weight:400}
        .account-profile-trigger strong{font-size:13px;font-weight:700;white-space:nowrap}
        .account-profile-menu{position:absolute;left:0;right:auto;top:calc(100% + 8px);width:min(270px,calc(100vw - 24px));box-sizing:border-box;background:#fff;border:1px solid #e6e1d8;border-radius:16px;box-shadow:0 14px 34px #14201420;padding:8px;color:#202820;overflow:hidden}
        .account-profile-menu-title{font-size:11px;text-transform:uppercase;letter-spacing:.09em;color:#737373;padding:9px 10px;margin:0}
        .account-profile-menu a{display:flex;gap:10px;align-items:center;min-width:0;padding:12px 10px;border-radius:10px;color:inherit;text-decoration:none;transition:background .15s}
        .account-profile-menu a:hover,.account-profile-menu a.is-active{background:#fff3e8}
        .account-profile-menu a strong{font-size:13px;font-weight:650;flex:1;min-width:0}.profile-selected{font-size:10px;font-weight:600;color:#b9500b;background:#ffead8;border-radius:999px;padding:4px 7px;white-space:nowrap}
        
        @media(max-width:600px){.account-profile-trigger{padding:5px 6px;gap:6px}.account-profile-trigger small{display:none}.account-profile-trigger strong{font-size:11px}.account-profile-menu{max-height:70vh;overflow:auto;left:0;right:auto;width:min(260px,calc(100vw - 24px))}}
      `}</style>
    </div>
  );
}
