"use client";
import { useEffect, useMemo, useState } from "react";
import MarketplaceImage from "@/components/MarketplaceImage";
import "./workspace.css";
import Link from "next/link";
import { ArrowRight, CircleHelp, FileText, LayoutDashboard, LockKeyhole, Megaphone, MessageCircle, PackageCheck, Settings2, ShieldCheck, ShoppingBag, Store, UserRound, Workflow } from "lucide-react";

type Account = { firstName?: string; email?: string; role?: string; sellerStatus?: string; profilePhotoUrl?: string | null };
type SellerApplicationStatus = "not_applied" | "pending" | "approved" | "rejected" | "suspended" | "loading";
const groups = [
 { title: "Customer support", subtitle: "Help, safety and direct support channels.", links: [
  { title: "Support centre", description: "Browse help articles and common questions.", href: "/help", icon: CircleHelp },
  { title: "Message support", description: "Contact the Kejetia support team.", href: "/messages", icon: MessageCircle },
  { title: "Kejetia AI Chat Bot", description: "Get help from the Kejetia AI assistant.", href: "/support/ai", icon: MessageCircle },
  { title: "Chat on WhatsApp", description: "Contact support on WhatsApp.", href: "https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support", icon: MessageCircle },
  { title: "Email support", description: "Email support@kejetiaonlinemall.com.", href: "mailto:support@kejetiaonlinemall.com", icon: CircleHelp },
  { title: "Safety & purchase guidance", description: "Read safety and direct-purchase guidance.", href: "/legal/support-policy", icon: ShieldCheck },
  { title: "Returns & refunds", description: "Read return guidance and ask about an order.", href: "/returns", icon: PackageCheck }
 ]},
 { title: "Shopping & orders", subtitle: "Your saved products and conversations.", links: [
  { title: "Orders & tracking", description: "Review order records and delivery updates.", href: "/orders", icon: PackageCheck },
  { title: "Saved items", description: "Find products you saved for later.", href: "/?saved=1", icon: ShoppingBag },
  { title: "Messages", description: "Message vendors and agree on payment and delivery directly.", href: "/messages", icon: MessageCircle }
 ]},
 { title: "Work & careers", subtitle: "Find opportunities or hire people across Ghana.", links: [
  { title: "Jobs & Careers", description: "Find jobs, create a private job-seeker profile, or draft vacancies.", href: "/jobs", icon: Workflow }
 ]},
 { title: "Sell & promote", subtitle: "Tools for vendors and advertisers.", links: [
  { title: "Open a vendor shop", description: "Complete vendor onboarding and manage your shop.", href: "/seller", icon: Store },
  { title: "Vendor guide", description: "Learn how to list and manage products.", href: "/seller-guide", icon: FileText },
  { title: "Vendor policies", description: "Review marketplace rules for vendors.", href: "/seller-policies", icon: ShieldCheck },
  { title: "Seller agreement", description: "Review vendor terms and responsibilities.", href: "/legal#seller-agreement", icon: FileText },
  { title: "Campaign planner", description: "Create and manage advertising campaigns.", href: "/advertise", icon: Megaphone }
 ]},
 { title: "Account & preferences", subtitle: "Your profile, language and security.", links: [
  { title: "Profile & account", description: "Manage your profile details and photo.", href: "/account", icon: UserRound },
  { title: "Settings & security", description: "Manage supported account and security settings.", href: "/settings", icon: Settings2 }
 ]},
 { title: "Legal & privacy", subtitle: "Policies and privacy choices.", links: [
  { title: "Privacy notice", description: "Learn how your personal information is handled.", href: "/privacy", icon: ShieldCheck },
  { title: "Terms and conditions", description: "Read the terms for using Kejetia.", href: "/terms", icon: FileText },
  { title: "Cookie preferences", description: "Manage optional cookie preferences.", href: "/cookies", icon: Settings2 }
 ]}
];
export default function WorkspacePage() {
 const [user, setUser] = useState<Account | null>(null);
 const [loading, setLoading] = useState(true);
 const [sellerStatus, setSellerStatus] = useState<SellerApplicationStatus>("loading");
 const [query, setQuery] = useState("");
 const [message, setMessage] = useState("");
 const [language, setLanguage] = useState("en");
 useEffect(() => { try { const saved = window.localStorage.getItem("kejetia-language"); if (saved === "en" || saved === "tw" || saved === "fr") setLanguage(saved); } catch {} }, []);
 useEffect(() => { try { window.localStorage.setItem("kejetia-language", language); } catch {} }, [language]);
 useEffect(() => {
  let active = true;
  fetch("/api/auth/me", { cache: "no-store" }).then(async response => response.ok ? (await response.json()).user || null : null)
   .then(async account => {
    if (!active) return;
    setUser(account);
    if (!account) { setSellerStatus("not_applied"); return; }
    try {
     const sellerResponse = await fetch("/api/seller/onboard", { cache: "no-store" });
     const sellerData = await sellerResponse.json().catch(() => ({}));
     if (active) setSellerStatus(sellerResponse.ok ? (sellerData.status || account.sellerStatus || "not_applied") : (account.sellerStatus || "not_applied"));
    } catch { if (active) setSellerStatus(account.sellerStatus || "not_applied"); }
   })
   .catch(() => { if (active) setMessage("Account details could not be loaded. Workspace tools remain available."); })
   .finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, []);
 const isApprovedSeller = sellerStatus === "approved";
 const filtered = useMemo(() => {
  const q = query.trim().toLowerCase();
  return groups.map(group => ({
   ...group,
   links: group.links
    .map(link => link.title === "Open a vendor shop" && isApprovedSeller
     ? { ...link, description: "Manage your approved vendor shop and product listings." }
     : link)
    .filter(link => !q || (group.title + " " + link.title + " " + link.description).toLowerCase().includes(q))
  })).filter(group => group.links.length);
 }, [query, isApprovedSeller]);
 const role = user?.role ? user.role.split(/[_-]/).map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(" ") : "Guest workspace";
 const signedIn = Boolean(user);
 return <main className="workspace-page"><div className="workspace-shell">
  <header className="workspace-topbar"><Link href="/" className="workspace-account-link">Marketplace home <ArrowRight size={15}/></Link></header>
  <section className="workspace-hero"><div><span className="workspace-eyebrow"><LayoutDashboard size={14}/> WORKSPACE OVERVIEW</span><h1>{user?.firstName ? "Welcome back, " + user.firstName : "Your Kejetia workspace"}</h1><p>Manage shopping, selling, support and account preferences from one organized place.</p><div className="workspace-actions"><Link href="/account" className="workspace-primary">{signedIn ? "Manage account" : "Sign in to your account"} <ArrowRight size={16}/></Link></div></div>
   <div className="workspace-profile"><div className="workspace-avatar">{user?.profilePhotoUrl ? <MarketplaceImage src={user.profilePhotoUrl} alt="Profile" fallbackSrc="/icons/icon-192.svg"/>  : <UserRound size={26}/>}</div><div><small>ACCOUNT STATUS</small><strong>{loading ? "Checking account…" : role}</strong><span>{loading ? "Loading profile" : signedIn ? (user?.email || "Account connected") : "Sign in for personalized tools"}</span></div><i className={signedIn ? "connected" : ""}/></div></section>
  {message && <p className="workspace-message" role="status">{message}</p>}
  {!loading && !signedIn && <section className="workspace-signin"><LockKeyhole size={20}/><div><strong>Sign in to personalize your workspace</strong><p>Some account, order and vendor actions require authentication or vendor approval.</p></div><Link href="/account">Sign in <ArrowRight size={15}/></Link></section>}
  <section className="workspace-language" aria-label="Language preferences"><div><strong>Language</strong><p>Choose your preferred marketplace language.</p></div><select aria-label="Marketplace language" value={language} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="tw">Asante Twi</option><option value="fr">Français</option></select></section>

  <section className="workspace-tools-heading"><div><span className="workspace-eyebrow">YOUR TOOLS</span><h2>Workspace tools</h2><p>Choose a section below to open the tool you need.</p></div><label className="workspace-search"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a tool or workflow…" aria-label="Search workspace tools"/>{query && <button type="button" onClick={() => setQuery("")}>Clear</button>}</label></section>
  <div className="workspace-groups">{filtered.map(group => <section className="workspace-group" id={group.title === "Shopping & orders" ? "saved-items" : undefined} key={group.title}><div className="workspace-group-title"><div><h3>{group.title}</h3><p>{group.subtitle}</p></div><span>{group.links.length} tools</span></div><div className="workspace-tool-grid">{group.links.map(link => { const Icon = link.icon; return <Link href={link.href} key={link.title} className="workspace-tool"><span className="workspace-tool-icon"><Icon size={20}/></span><span><strong>{link.title}</strong><small>{link.description}</small></span><ArrowRight className="workspace-tool-arrow" size={16}/></Link>; })}</div></section>)}
   {!filtered.length && <div className="workspace-empty"><Workflow size={25}/><strong>No matching tools</strong><p>Try orders, vendor, campaign, settings or help.</p><button onClick={() => setQuery("")}>Show all tools</button></div>}
  </div>

  <footer className="workspace-footer"><span>Kejetia Online Mall · Workspace</span><Link href="/">Return to marketplace</Link></footer>
 </div></main>;
}
