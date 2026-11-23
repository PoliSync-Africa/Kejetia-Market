"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Building2, ChevronDown, CircleUserRound, Store, LogIn, UserPlus } from "lucide-react";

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
    let requestId = 0;

    async function refreshAccount() {
      const currentRequest = ++requestId;
      try {
        const me = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const meData = await me.json().catch(() => ({}));
        if (!active || currentRequest !== requestId) return;
        const currentUser = me.ok && meData?.authenticated === true ? meData.user : null;
        setUser(currentUser || null);
        if (!currentUser) {
          setCompanies([]);
          setOpen(false);
          return;
        }
        const apps = await fetch("/api/advertising/applications", { cache: "no-store", credentials: "same-origin" });
        if (apps.ok) {
          const appData = await apps.json().catch(() => ({}));
          if (active && currentRequest === requestId && Array.isArray(appData.items)) {
            setCompanies(appData.items.filter((item: Company) => item && typeof item.businessName === "string"));
          }
        }
      } catch {
        if (active && currentRequest === requestId) {
          setUser(null);
          setCompanies([]);
          setOpen(false);
        }
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refreshAccount();
    }

    void refreshAccount();
    window.addEventListener("focus", refreshAccount);
    window.addEventListener("pageshow", refreshAccount);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshAccount);
      window.removeEventListener("pageshow", refreshAccount);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname]);

  useEffect(() => {
    function close(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);


  const onCompanyArea = pathname.startsWith("/advertise");
  const onSellerArea = pathname.startsWith("/seller");

  return (
    <div ref={root} className="account-profile-switcher">
      <button type="button" className="account-profile-trigger" aria-expanded={open} aria-haspopup="menu" aria-label="Open account menu" onClick={() => setOpen(value => !value)}>
        {user?.profilePhotoUrl ? <Image className="profile-avatar" src={user.profilePhotoUrl} alt="" width={40} height={40} unoptimized /> : <CircleUserRound className="profile-avatar-fallback" size={24} />}
        <strong className="account-display-name">{user ? user.firstName || user.legalFirstName || "My account" : "Profile"}</strong>
        <ChevronDown size={17} />
      </button>
      {open && <div className="account-profile-menu" role="menu" aria-label="Switch account profile">
        {!user ? <>
          <p className="account-profile-menu-title">Welcome to Kejetia Online Mall</p>
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)}>
            <LogIn size={15} /><span className="profile-option"><strong>Sign in</strong><small>Access your account and orders</small></span>
          </Link>
          <Link role="menuitem" href="/signup" onClick={() => setOpen(false)}>
            <UserPlus size={15} /><span className="profile-option"><strong>Create account</strong><small>Join Kejetia Online Mall</small></span>
          </Link>
        </> : <>
        <p className="account-profile-menu-title">Switch to</p>
        <Link role="menuitem" href="/" onClick={() => setOpen(false)} className={!onCompanyArea && !onSellerArea ? "is-active" : ""}>
          <CircleUserRound size={15} /><span className="profile-option"><strong>Customer Account</strong><small>Shop, contact vendors and manage saved items</small></span>
          
        </Link>
        <Link role="menuitem" href={companies.length > 0 ? "/advertise" : "/advertiser/signup"} onClick={() => setOpen(false)} className={onCompanyArea ? "is-active" : ""}>
          <Building2 size={15} /><span className="profile-option"><strong>Business Account</strong><small>Advertisements, billing and campaign reports</small></span>
          
        </Link>
        <Link role="menuitem" href="/seller" onClick={() => setOpen(false)} className={onSellerArea ? "is-active" : ""}>
          <Store size={15} /><span className="profile-option"><strong>Vendor Account</strong><small>Store, listings and sales</small></span>
          
        </Link>
        </>}
      </div>}
      <style jsx>{`
        .account-profile-switcher{position:relative;z-index:70;display:inline-flex;vertical-align:middle;max-width:100%;font-family:inherit}
        .profile-avatar{width:34px;height:34px;flex:0 0 34px;object-fit:cover;border-radius:50%;border:1px solid #e6e1d8}
        .profile-avatar-fallback{flex:0 0 24px;color:#26352b}
        .account-profile-trigger{display:flex;align-items:center;justify-content:center;gap:9px;max-width:100%;min-width:0;border:1px solid transparent;border-radius:999px;background:transparent;color:#202820;padding:5px 8px;cursor:pointer;transition:background .15s,border-color .15s}
        .account-profile-trigger:hover,.account-profile-trigger:focus-visible{background:#fff3e8;border-color:#f4d4b9;outline:none}
        .account-display-name{font-size:14px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
        .account-profile-menu{position:absolute;right:0;left:auto;top:calc(100% + 8px);width:min(300px,calc(100vw - 24px));box-sizing:border-box;background:#fff;border:1px solid #e6e1d8;border-radius:16px;box-shadow:0 14px 34px #14201420;padding:8px;color:#202820;overflow:hidden}
        .account-profile-menu-title{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#737373;padding:7px 10px;margin:0}
        .account-profile-menu a{display:flex;gap:8px;align-items:flex-start;min-width:0;padding:10px 10px;border-radius:9px;color:inherit;text-decoration:none;transition:background .15s}
        .account-profile-menu a:hover{background:#f5f7f3}.account-profile-menu a.is-active{background:#e8f5e9;color:#176b36}.account-profile-menu a.is-active small{color:#39744d}.account-profile-menu a.is-active svg{color:#218044}
        .profile-option{display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}
        .account-profile-menu a strong{font-size:12px;font-weight:650;line-height:1.3}
        .account-profile-menu a small{font-size:10px;color:#73766f;font-weight:400;line-height:1.35;white-space:normal}
        @media(max-width:600px){.account-profile-trigger{gap:6px;padding:4px 5px}.profile-avatar{width:30px;height:30px;flex-basis:30px}.account-display-name{font-size:12px;max-width:95px}.account-profile-menu{width:min(290px,calc(100vw - 24px));max-height:70vh;overflow:auto}}
      `}</style>
    </div>
  );
}
