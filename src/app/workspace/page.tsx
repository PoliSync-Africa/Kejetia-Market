"use client";
import { useEffect, useMemo, useState } from "react";
import "./workspace.css";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BarChart3, CircleHelp, FileText, LayoutDashboard, LockKeyhole, Megaphone, PackageCheck, Settings2, ShieldCheck, ShoppingBag, ShoppingCart, Store, Truck, UserRound, Workflow } from "lucide-react";

type Account = { firstName?: string; email?: string; role?: string; sellerStatus?: string; profilePhotoUrl?: string | null };
type SellerApplicationStatus = "not_applied" | "pending" | "approved" | "rejected" | "suspended" | "loading";
const groups = [
 { title: "Commerce workflow", subtitle: "Follow purchases from cart to delivery. Seller tools are available only to approved sellers.", links: [
  { title: "Orders & delivery", description: "Review purchases and available tracking details.", href: "/orders", icon: Truck },
  { title: "Cart & checkout", description: "Review items and continue to checkout.", href: "/cart", icon: ShoppingCart },
  { title: "Seller centre", description: "Manage seller onboarding and product listings.", href: "/seller", icon: Store }
 ]},
 { title: "Business & growth", subtitle: "Seller and business tools appear only for approved sellers.", links: [
  { title: "Campaign planner", description: "Plan advertising goals, media and placements.", href: "/advertise", icon: Megaphone },
  { title: "Seller operations", description: "Review your shop, application and catalogue workflow.", href: "/seller", icon: BarChart3 },
  { title: "Seller guide", description: "Review marketplace requirements and seller guidance.", href: "/seller#agreement", icon: FileText }
 ]},
 { title: "Account, preferences & trust", subtitle: "Keep profile, privacy and security settings current.", links: [
  { title: "Profile & identity", description: "Maintain account details and profile photo.", href: "/account", icon: UserRound },
  { title: "Preferences", description: "Manage notifications, language, currency and privacy.", href: "/settings", icon: Settings2 },
  { title: "Privacy & security", description: "Review account protection and privacy choices.", href: "/settings", icon: ShieldCheck },
  { title: "Help centre", description: "Find guidance for orders, returns and account support.", href: "/help", icon: CircleHelp }
 ]}
];
export default function WorkspacePage() {
 const [user, setUser] = useState<Account | null>(null);
 const [loading, setLoading] = useState(true);
 const [sellerStatus, setSellerStatus] = useState<SellerApplicationStatus>("loading");
 const [query, setQuery] = useState("");
 const [message, setMessage] = useState("");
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
  <header className="workspace-topbar"><Link href="/" className="workspace-back"><ArrowLeft size={16}/> Kejetia Market</Link><nav><Link href="/help" aria-label="Help centre"><CircleHelp size={18}/></Link><Link href="/settings" aria-label="Settings"><Settings2 size={18}/></Link><Link href="/account" className="workspace-account-link"><UserRound size={16}/> Account</Link></nav></header>
  <section className="workspace-hero"><div><span className="workspace-eyebrow"><LayoutDashboard size={14}/> WORKSPACE OVERVIEW</span><h1>{user?.firstName ? "Welcome back, " + user.firstName : "Your Kejetia workspace"}</h1><p>A consistent home for shopping, orders, delivery tracking and account management.</p><div className="workspace-actions"><Link href="/account" className="workspace-primary">{signedIn ? "Manage account" : "Sign in to your account"} <ArrowRight size={16}/></Link><Link href="/orders" className="workspace-secondary">View orders</Link></div></div>
   <div className="workspace-profile"><div className="workspace-avatar">{user?.profilePhotoUrl ? <img src={user.profilePhotoUrl} alt="Profile"/> : <UserRound size={26}/>}</div><div><small>ACCOUNT STATUS</small><strong>{loading ? "Checking account…" : role}</strong><span>{loading ? "Loading profile" : signedIn ? (user?.email || "Account connected") : "Sign in for personalized tools"}</span></div><i className={signedIn ? "connected" : ""}/></div></section>
  {message && <p className="workspace-message" role="status">{message}</p>}
  {!loading && !signedIn && <section className="workspace-signin"><LockKeyhole size={20}/><div><strong>Sign in to personalize your workspace</strong><p>Some account, order and seller actions require authentication or seller approval.</p></div><Link href="/account">Sign in <ArrowRight size={15}/></Link></section>}
  <section className="workspace-quick" aria-label="Quick actions">
   <Link href="/orders"><PackageCheck/><span><strong>Orders</strong><small>Purchases & tracking</small></span><ArrowRight/></Link>
   <Link href="/cart"><ShoppingBag/><span><strong>Cart</strong><small>Review your items</small></span><ArrowRight/></Link>
   <Link href="/seller"><Store/><span><strong>Seller centre</strong><small>Shop & products</small></span><ArrowRight/></Link>
   <Link href="/advertise"><Megaphone/><span><strong>Campaign planner</strong><small>Promote your brand</small></span><ArrowRight/></Link>
  </section>
  <section className="workspace-tools-heading"><div><span className="workspace-eyebrow">STANDARD WORKSPACE COMPONENTS</span><h2>Tools for every step</h2><p>Clear actions, predictable navigation and workflow-focused destinations.</p></div><label className="workspace-search"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a tool or workflow…" aria-label="Search workspace tools"/>{query && <button type="button" onClick={() => setQuery("")}>Clear</button>}</label></section>
  <div className="workspace-groups">{filtered.map(group => <section className="workspace-group" key={group.title}><div className="workspace-group-title"><div><h3>{group.title}</h3><p>{group.subtitle}</p></div><span>{group.links.length} tools</span></div><div className="workspace-tool-grid">{group.links.map(link => { const Icon = link.icon; return <Link href={link.href} key={link.title} className="workspace-tool"><span className="workspace-tool-icon"><Icon size={20}/></span><span><strong>{link.title}</strong><small>{link.description}</small></span><ArrowRight className="workspace-tool-arrow" size={16}/></Link>; })}</div></section>)}
   {!filtered.length && <div className="workspace-empty"><Workflow size={25}/><strong>No matching tools</strong><p>Try orders, seller, campaign, settings or help.</p><button onClick={() => setQuery("")}>Show all tools</button></div>}
  </div>
  <section className="workspace-workflow"><div className="workspace-workflow-title"><Workflow size={21}/><div><span className="workspace-eyebrow">STANDARDIZED WORKFLOW</span><h2>Follow the right sequence</h2><p>Use clear stages for marketplace actions and check status in the relevant tool.</p></div></div><div className="workspace-steps"><div><b>01</b><strong>Set up</strong><p>Keep account and contact details current.</p></div><div><b>02</b><strong>Prepare</strong><p>{isApprovedSeller ? "Review your cart, listing or campaign details." : "Review your cart and checkout details."}</p></div><div><b>03</b><strong>Submit</strong><p>{isApprovedSeller ? "Send your order, listing or campaign for processing." : "Place your order when you are ready."}</p></div><div><b>04</b><strong>Track</strong><p>Check your order or approved seller workspace for updates.</p></div></div></section>
  <footer className="workspace-footer"><span>Kejetia Market · Workspace</span><div><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/help">Support</Link></div></footer>
 </div></main>;
}
