"use client";
import { useEffect, useMemo, useState } from "react";
import MarketplaceImage from "@/components/MarketplaceImage";
import "./workspace.css";
import Link from "next/link";
import { ArrowRight, CircleHelp, FileText, LayoutDashboard, LockKeyhole, Megaphone, MessageCircle, PackageCheck, Settings2, ShieldCheck, ShoppingBag, Store, Truck, UserRound, Workflow } from "lucide-react";

type Account = { firstName?: string; email?: string; role?: string; sellerStatus?: string; profilePhotoUrl?: string | null };
type SellerApplicationStatus = "not_applied" | "pending" | "approved" | "rejected" | "suspended" | "loading";
const groups = [
 { title: "Customer care", subtitle: "Each support feature opens its own dedicated page.", links: [
  { title: "Help centre", description: "Browse customer support guidance and common questions.", href: "/help", icon: CircleHelp },
  { title: "Track my orders", description: "View order history, payment status and delivery tracking.", href: "/orders", icon: Truck },
  { title: "Returns & refunds", description: "Read return guidance and contact support about an order.", href: "/returns", icon: PackageCheck },
  { title: "Contact support", description: "Contact the customer care team by email.", href: "mailto:support@kejetiaonlinemall.com", icon: CircleHelp }
 ]},
 { title: "Shopping & orders", subtitle: "Shopping tools remain separate from profile and account settings.", links: [
  { title: "Saved items", description: "Return to products you saved for later.", href: "/?saved=1", icon: ShoppingBag },
  { title: "Messages", description: "Ask sellers questions and reply to buyer enquiries.", href: "/messages", icon: MessageCircle }
 ]},
 { title: "Sell with us", subtitle: "Vendor operations, guidance, and advertising have their own destinations.", links: [
  { title: "Company advertising", description: "Create and manage advertising campaigns and placements.", href: "/advertise", icon: Megaphone },
  { title: "Open a vendor shop", description: "Complete vendor onboarding and manage your shop.", href: "/seller", icon: Store },
  { title: "Vendor guide", description: "Follow the steps for listings, orders and customer service.", href: "/seller-guide", icon: FileText },
  { title: "Vendor policies", description: "Review listing, fulfilment, prohibited conduct and vendor rules.", href: "/seller-policies", icon: ShieldCheck },
  { title: "Seller agreement", description: "Read the vendor agreement and responsibilities.", href: "/legal#seller-agreement", icon: FileText }
 ]},
 { title: "Legal & privacy", subtitle: "Legal documents and privacy choices are independent of account management.", links: [
  { title: "Privacy notice", description: "Understand personal information handling and your privacy choices.", href: "/privacy", icon: ShieldCheck },
  { title: "Terms and conditions", description: "Read the platform terms before using the marketplace.", href: "/terms", icon: FileText },
  { title: "Cookie preferences", description: "Set your optional cookie and browser-storage preferences.", href: "/cookies", icon: Settings2 }
 ]},
 { title: "Account & security", subtitle: "Only account-specific tasks are grouped here.", links: [
  { title: "Profile & identity", description: "Manage your profile details and profile photo.", href: "/account", icon: UserRound },
  { title: "Preferences", description: "Manage account preferences and supported settings.", href: "/settings", icon: Settings2 },
  { title: "Privacy & security settings", description: "Review supported security and account protection settings.", href: "/settings", icon: LockKeyhole }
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
 const filtered = useMemo(() => {
  const q = query.trim().toLowerCase();
  return groups.map(group => ({ ...group, links: group.links.filter(link => !q || (group.title + " " + link.title + " " + link.description).toLowerCase().includes(q)) })).filter(group => group.links.length);
 }, [query]);
 const role = user?.role ? user.role.split(/[_-]/).map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(" ") : "Guest workspace";
 const signedIn = Boolean(user);
 const isApprovedSeller = sellerStatus === "approved";
 return <main className="workspace-page"><div className="workspace-shell">
  <header className="workspace-topbar"><nav><Link href="/help" aria-label="Help centre"><CircleHelp size={18}/></Link><Link href="/settings" aria-label="Settings"><Settings2 size={18}/></Link><Link href="/account" className="workspace-account-link"><UserRound size={16}/> Account</Link></nav></header>
  <section className="workspace-hero"><div><span className="workspace-eyebrow"><LayoutDashboard size={14}/> WORKSPACE OVERVIEW</span><h1>{user?.firstName ? "Welcome back, " + user.firstName : "Your Kejetia workspace"}</h1><p>A central workspace for customer care, shopping, seller operations, advertising, legal documents and preferences. Each feature opens separately.</p><div className="workspace-actions"><Link href="/account" className="workspace-primary">{signedIn ? "Manage account" : "Sign in to your account"} <ArrowRight size={16}/></Link><Link href="/orders" className="workspace-secondary">View orders</Link></div></div>
   <div className="workspace-profile"><div className="workspace-avatar">{user?.profilePhotoUrl ? <MarketplaceImage src={user.profilePhotoUrl} alt="Profile" fallbackSrc="/icons/icon-192.svg"/>  : <UserRound size={26}/>}</div><div><small>ACCOUNT STATUS</small><strong>{loading ? "Checking account…" : role}</strong><span>{loading ? "Loading profile" : signedIn ? (user?.email || "Account connected") : "Sign in for personalized tools"}</span></div><i className={signedIn ? "connected" : ""}/></div></section>
  {message && <p className="workspace-message" role="status">{message}</p>}
  {!loading && !signedIn && <section className="workspace-signin"><LockKeyhole size={20}/><div><strong>Sign in to personalize your workspace</strong><p>Some account, order and vendor actions require authentication or vendor approval.</p></div><Link href="/account">Sign in <ArrowRight size={15}/></Link></section>}
  <section className="workspace-language" aria-label="Language preferences"><div><strong>Language</strong><p>Choose your preferred marketplace language.</p></div><select aria-label="Marketplace language" value={language} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="tw">Asante Twi</option><option value="fr">Français</option></select></section>
  <section className="workspace-quick" aria-label="Quick actions">
   <Link href="/orders"><PackageCheck/><span><strong>Orders</strong><small>Purchases & tracking</small></span><ArrowRight/></Link>
   <Link href="/?saved=1"><ShoppingBag/><span><strong>Saved items</strong><small>Review products you saved</small></span><ArrowRight/></Link>
   <Link href="/messages"><MessageCircle/><span><strong>Messages</strong><small>Buyer and seller conversations</small></span><ArrowRight/></Link>
   <Link href="/seller"><Store/><span><strong>Vendor Centre</strong><small>Shop & products</small></span><ArrowRight/></Link>
   <Link href="/advertise"><Megaphone/><span><strong>Campaign planner</strong><small>Promote your brand</small></span><ArrowRight/></Link>
  </section>
  <section className="workspace-tools-heading"><div><span className="workspace-eyebrow">STANDARD WORKSPACE COMPONENTS</span><h2>All platform features</h2><p>Choose a feature below. Customer care, vendor tools, legal documents and account management each have their own destination.</p></div><label className="workspace-search"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a tool or workflow…" aria-label="Search workspace tools"/>{query && <button type="button" onClick={() => setQuery("")}>Clear</button>}</label></section>
  <div className="workspace-groups">{filtered.map(group => <section className="workspace-group" id={group.title === "Shopping & orders" ? "saved-items" : undefined} key={group.title}><div className="workspace-group-title"><div><h3>{group.title}</h3><p>{group.subtitle}</p></div><span>{group.links.length} tools</span></div><div className="workspace-tool-grid">{group.links.map(link => { const Icon = link.icon; return <Link href={link.href} key={link.title} className="workspace-tool"><span className="workspace-tool-icon"><Icon size={20}/></span><span><strong>{link.title}</strong><small>{link.description}</small></span><ArrowRight className="workspace-tool-arrow" size={16}/></Link>; })}</div></section>)}
   {!filtered.length && <div className="workspace-empty"><Workflow size={25}/><strong>No matching tools</strong><p>Try orders, vendor, campaign, settings or help.</p><button onClick={() => setQuery("")}>Show all tools</button></div>}
  </div>
  <section className="workspace-workflow"><div className="workspace-workflow-title"><Workflow size={21}/><div><span className="workspace-eyebrow">STANDARDIZED WORKFLOW</span><h2>Follow the right sequence</h2><p>Use clear stages for marketplace actions and check status in the relevant tool.</p></div></div><div className="workspace-steps"><div><b>01</b><strong>Set up</strong><p>Keep account and contact details current.</p></div><div><b>02</b><strong>Prepare</strong><p>{isApprovedSeller ? "Review your listing or campaign details." : "Review product details and seller contact information."}</p></div><div><b>03</b><strong>Submit</strong><p>{isApprovedSeller ? "Send your order, listing or campaign for processing." : "Contact the seller to agree on payment and delivery."}</p></div><div><b>04</b><strong>Track</strong><p>Check your order or approved vendor workspace for updates.</p></div></div></section>
  <footer className="workspace-footer"><span>Kejetia Online Mall · Workspace</span><div><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/help">Support</Link></div></footer>
 </div></main>;
}
