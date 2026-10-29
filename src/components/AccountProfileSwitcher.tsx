"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronDown, CircleUserRound, Store } from "lucide-react";

type User = { firstName?: string; role?: string; sellerStatus?: string };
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
        <p className="account-profile-menu-title">Switch profile</p>
        <Link role="menuitem" href="/" onClick={() => setOpen(false)} className={!onCompanyArea && !onSellerArea ? "is-active" : ""}>
          <CircleUserRound size={18} /><span><strong>Personal profile</strong><small>Shop, saved items and your orders</small></span>
        </Link>
        {(user.role === "seller" || user.sellerStatus === "pending" || user.sellerStatus === "approved") && <Link role="menuitem" href="/seller" onClick={() => setOpen(false)} className={onSellerArea ? "is-active" : ""}>
          <Store size={18} /><span><strong>Seller profile</strong><small>{user.sellerStatus === "approved" ? "Manage your store and products" : "Seller application and status"}</small></span>
        </Link>}
        {companies.map((company, index) => <Link key={company._id || company.businessName || index} role="menuitem" href="/advertise" onClick={() => setOpen(false)} className={onCompanyArea ? "is-active" : ""}>
          <Building2 size={18} /><span><strong>{company.businessName || "Company profile"}</strong><small>Campaigns, billing and performance · {company.status || "pending"}</small></span>
        </Link>)}
        {companies.length === 0 && <Link role="menuitem" href="/advertiser/signup" onClick={() => setOpen(false)}>
          <Building2 size={18} /><span><strong>Add company profile</strong><small>Create a business advertising profile</small></span>
        </Link>}
        {user.role !== "seller" && user.sellerStatus !== "approved" && <Link role="menuitem" href="/seller" onClick={() => setOpen(false)}>
          <Store size={18} /><span><strong>Become a seller</strong><small>Apply to open your marketplace store</small></span>
        </Link>}
      </div>}
      <style jsx>{`
        .account-profile-switcher{position:fixed;z-index:70;right:14px;top:14px;font-family:inherit}
        .account-profile-trigger{display:flex;align-items:center;gap:9px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;color:#171717;padding:9px 12px;box-shadow:0 4px 18px #0000000d;cursor:pointer}
        .account-profile-trigger span,.account-profile-menu a span{display:flex;flex-direction:column;text-align:left;gap:2px}
        .account-profile-trigger small,.account-profile-menu small{font-size:11px;color:#737373;font-weight:400}
        .account-profile-trigger strong{font-size:12px;font-weight:700}
        .account-profile-menu{position:absolute;right:0;top:calc(100% + 8px);width:min(330px,calc(100vw - 28px));background:#fff;border:1px solid #e5e7eb;border-radius:16px;box-shadow:0 16px 40px #0000001a;padding:8px;color:#171717}
        .account-profile-menu-title{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#737373;padding:7px 10px;margin:0}
        .account-profile-menu a{display:flex;gap:10px;align-items:center;padding:11px 10px;border-radius:10px;color:inherit;text-decoration:none}
        .account-profile-menu a:hover,.account-profile-menu a.is-active{background:#fff3eb}
        .account-profile-menu a strong{font-size:13px;font-weight:650}
        .account-profile-menu a small{font-size:11px;line-height:1.4}
        @media(max-width:600px){.account-profile-switcher{top:8px;right:8px}.account-profile-trigger{padding:8px 9px;gap:6px}.account-profile-trigger small{display:none}.account-profile-trigger strong{font-size:11px}.account-profile-menu{max-height:70vh;overflow:auto}}
      `}</style>
    </div>
  );
}
