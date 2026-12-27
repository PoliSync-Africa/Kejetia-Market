import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { Activity, ArrowLeft, ArrowUpRight, BellRing, ClipboardList, FileText, Megaphone, PackageCheck, ShieldAlert, Store, Users, WalletCards, BarChart3, RefreshCw } from "lucide-react";

const sections = [
 { title: "Alerts & security events", description: "Review access events, failed sign-ins, suspicious activity and audited privileged actions.", links: [
  { label: "Audit & security logs", detail: "Searchable records of admin actions and security events", href: "/admin/audit-logs", icon: ClipboardList },
  { label: "Security surveillance", detail: "Rate limits, sign-in failures and suspicious activity", href: "/super-admin/security-surveillance", icon: ShieldAlert },
  { label: "System health", detail: "Application and primary database health checks", href: "/super-admin/system-health", icon: Activity }
 ]},
 { title: "Applications & approvals", description: "Go directly to application queues and account governance tools.", links: [
  { label: "Seller applications", detail: "Review onboarding applications and seller eligibility", href: "/admin/accounts", icon: Store },
  { label: "Accounts & staff", detail: "Manage account status, staff access and permissions", href: "/admin/staff", icon: Users },
  { label: "Account governance", detail: "Buyer and seller reports, warnings and suspensions", href: "/super-admin/accounts", icon: PackageCheck }
 ]},
 { title: "Reports & intelligence", description: "Open reporting dashboards and marketplace performance insights.", links: [
  { label: "Reports & analytics", detail: "Marketplace performance, search visibility and AI insights", href: "/super-admin/analytics", icon: BarChart3 },
  { label: "Vendor subscriptions & revenue", detail: "Verified subscription payments and preserved historical financial records", href: "/admin/finance", icon: WalletCards },
  { label: "Historical order records", detail: "Inspect legacy order records for audit purposes; new buyer-vendor sales are arranged directly", href: "/admin/orders", icon: FileText }
 ]},
 { title: "Marketplace updates & operations", description: "Check operational queues and campaign activity that may need attention.", links: [
  { label: "Historical order records", detail: "Review legacy order and fulfilment records without implying a new Kejetia checkout", href: "/admin/orders", icon: RefreshCw },
  { label: "Promotions & advertising", detail: "Review campaign submissions and advertising operations", href: "/super-admin/advertising", icon: Megaphone },
  { label: "Products & inventory", detail: "Review listings, categories, discounts and moderation", href: "/admin/products", icon: PackageCheck }
 ]}
];

export default async function SuperAdminNotificationsPage() {
 const admin = await getCurrentSuperAdmin();
 if (!admin) redirect("/super-admin/login");
 return <main className="sa-notifications-page"><div className="sa-notifications-shell">
  <Link href="/super-admin" className="sa-notifications-back"><ArrowLeft size={16} /> Super Admin dashboard</Link>
  <header className="sa-notifications-hero">
   <span className="sa-notifications-kicker"><BellRing size={15} /> SUPER ADMIN / OPERATIONS FEED</span>
   <h1>Notifications & updates</h1>
   <p>One place to reach security alerts, application queues, reports, marketplace operations and platform updates. Open each source to review its current records.</p>
   <div className="sa-notifications-note"><Activity size={16} /><span><strong>Live source links</strong> — this centre routes to underlying admin panels; it does not invent alert counts or mark records as read.</span></div>
  </header>
  <div className="sa-notifications-section-heading"><div><span>CONTROL CENTRE</span><h2>Everything that may need attention</h2></div><span className="sa-notifications-count">{sections.reduce((total, section) => total + section.links.length, 0)} destinations</span></div>
  <div className="sa-notifications-grid">{sections.map(section => <section className="sa-notifications-group" key={section.title}>
   <div className="sa-notifications-group-heading"><h2>{section.title}</h2><p>{section.description}</p></div>
   <div className="sa-notifications-links">{section.links.map(item => { const Icon = item.icon; return <Link className="sa-notifications-link" href={item.href} key={item.href}>
    <span className="sa-notifications-link-icon"><Icon size={19} /></span><span className="sa-notifications-link-copy"><strong>{item.label}</strong><small>{item.detail}</small></span><ArrowUpRight className="sa-notifications-arrow" size={17} />
   </Link>; })}</div>
  </section>)}</div>
  <p className="sa-notifications-footer">For accurate status and auditability, alerts and reports are viewed in their source panels. Access remains protected by the relevant Super Admin and step-up verification rules.</p>
 </div></main>;
}
