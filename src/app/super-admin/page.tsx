import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminSignOutButton from "@/components/SuperAdminSignOutButton";
import SuperAdminOverviewMetrics from "@/components/SuperAdminOverviewMetrics";
import MetaPixelStatusCard from "@/components/MetaPixelStatusCard";
import { ShieldCheck, Users, Store, Package, ShoppingCart, WalletCards, Megaphone, Settings, ClipboardList, ArrowUpRight, LockKeyhole, Scale, Activity, Sparkles, ReceiptText, Truck, BarChart3, ShieldAlert, Search, Bell, BrainCircuit } from "lucide-react";

const panels = [
  { title: "Accounts & staff", description: "Manage staff access, approved permissions and account status.", href: "/admin/staff", icon: Users, status: "Existing panel" },
  { title: "User reports & discipline", description: "Review seller, buyer and business account totals; search accounts and record audited warnings, suspensions and reactivations.", href: "/super-admin/accounts", icon: Users, status: "Existing panel" },
  { title: "Marketplace finance", description: "Review paid orders, platform fees and seller net totals.", href: "/admin/finance", icon: WalletCards, status: "Read-only" },
  { title: "Mobile Money payout review", description: "Verify wallet ownership using provider evidence before a seller destination becomes payout-eligible.", href: "/super-admin/payout-verification", icon: WalletCards, status: "Security control" },
  { title: "Seller reconciliation", description: "Review delivery-related seller requests and record audited decisions without initiating payouts.", href: "/admin/reconciliation", icon: ReceiptText, status: "Manual review" },
  { title: "Unpaid payment-expiry review", description: "Inspect inconclusive payment checks, retry timing and attempts; record an audit note without releasing inventory.", href: "/super-admin/payment-expiry-review", icon: ClipboardList, status: "Security control" },
  { title: "Business Account advertising review", description: "Review submitted advertisements and campaign content. Business Account creation is self-service; each campaign still requires review.", href: "/admin/advertising", icon: Megaphone, status: "Campaign approval" },
  { title: "Vendor Promotions & Business Advertising", description: "Manage Vendor Promotion scheduling separately from Business Account campaigns, monitor business profiles and billing evidence, and investigate campaign issues.", href: "/super-admin/advertising", icon: Megaphone, status: "Security control" },
  { title: "Order disputes", description: "Review buyer disputes, record decisions and keep unsafe payouts on hold.", href: "/super-admin/disputes", icon: Scale, status: "Existing panel" },
  { title: "Fraud Detection Intelligence", description: "Surface suspicious payment, order, dispute and payout patterns for evidence-based human review.", href: "/super-admin/fraud-intelligence", icon: ShieldAlert, status: "Security control" },
  { title: "Verify sensitive actions", description: "Refresh your password and MFA verification before privileged changes.", href: "/super-admin/step-up", icon: LockKeyhole, status: "Security control" },
  { title: "Delivery tracking & records", description: "Search shipment records, inspect seller handovers, review delivery timelines and flag tracking exceptions.", href: "/super-admin/delivery-tracking", icon: Truck, status: "Read-only" },
  { title: "Orders", description: "Monitor order processing, fulfilment and exceptions.", href: "/admin/orders", icon: ShoppingCart, status: "Read-only" },
  { title: "Seller applications", description: "Review seller onboarding details and approve or reject applications.", href: "/admin/accounts", icon: Store, status: "Existing panel" },
  { title: "Products & inventory", description: "Oversee listings, categories, discounts and moderation.", href: "/admin/products", icon: Package, status: "Existing panel" },
  { title: "Audit & security", description: "Review privileged actions and access-control events with searchable, paginated records.", href: "/admin/audit-logs", icon: ClipboardList, status: "Read-only" },
  { title: "Anti-Hacker Security Surveillance", description: "Monitor failed sign-ins, rate-limit events and privileged activity with masked identifiers and severity-ranked evidence.", href: "/super-admin/security-surveillance", icon: ShieldAlert, status: "Security control" },
  { title: "Analytics & AI Intelligence", description: "Monitor search visibility, consented visitors, marketplace performance, AI insights and scheduled reports.", href: "/super-admin/analytics", icon: BarChart3, status: "Existing panel" },
  { title: "Vendor registration attribution", description: "Review registration sources, date-range trends and attribution coverage.", href: "/super-admin/attribution", icon: BarChart3, status: "Read-only analytics" },
  { title: "System health", description: "Check the application health endpoint and primary database connectivity.", href: "/super-admin/system-health", icon: Activity, status: "Read-only checks" },
  { title: "Platform Experience & Soundbox", description: "Run staging diagnostics, inspect browser experience evidence and test audible alerts.", href: "/super-admin/soundbox", icon: Activity, status: "Staging only" },
  { title: "Maintenance mode", description: "Turn public marketplace access off or on, or schedule a maintenance window with an audited reason.", href: "/super-admin/maintenance", icon: Settings, status: "Security control" },
  { title: "Platform settings", description: "Review locked marketplace policies and manage the supported low-stock default.", href: "/admin/settings", icon: Settings, status: "Limited write access" }
];

export default async function SuperAdminDashboardPage({ searchParams }: { searchParams?: Promise<{ q?: string | string[] }> }) {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) redirect("/super-admin/login");

  const params = searchParams ? await searchParams : {};
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const searchValue = (rawQuery ?? "").trim();
  const query = searchValue.toLowerCase();
  const visiblePanels = query ? panels.filter(panel => `${panel.title} ${panel.description} ${panel.status}`.toLowerCase().includes(query)) : panels;

  return (
    <main className="super-admin-console">
      <aside className="super-admin-sidebar" aria-label="Super Admin navigation">
        <Link href="/super-admin" className="super-admin-brand"><span className="super-admin-brand-mark"><ShoppingCart size={21} /></span><span><strong>KEJETIA MARKET</strong><small>ONLINE SHOPPING MALL</small></span></Link>
        <div className="super-admin-side-label">CONTROL CENTRE</div>
        <Link href="/super-admin" className="super-admin-nav-link active"><Activity size={16} /> Dashboard</Link>
        <div className="super-admin-side-label">OPERATIONS</div>
        <Link href="/super-admin/accounts" className="super-admin-nav-link"><Users size={16} /> Accounts & staff</Link>
        <Link href="/admin/products" className="super-admin-nav-link"><Package size={16} /> Marketplace</Link>
        <Link href="/admin/orders" className="super-admin-nav-link"><ShoppingCart size={16} /> Orders</Link>
        <Link href="/admin/finance" className="super-admin-nav-link"><WalletCards size={16} /> Finance</Link>
        <Link href="/super-admin/advertising" className="super-admin-nav-link"><Megaphone size={16} /> Promotions</Link>
        <Link href="/super-admin/disputes" className="super-admin-nav-link"><Scale size={16} /> Trust & safety</Link>
        <div className="super-admin-side-label">GOVERNANCE</div>
        <Link href="/super-admin/analytics" className="super-admin-nav-link"><BarChart3 size={16} /> Reports & analytics</Link>
        <Link href="/admin/audit-logs" className="super-admin-nav-link"><ClipboardList size={16} /> Audit logs</Link>
        <Link href="/super-admin/system-health" className="super-admin-nav-link"><Activity size={16} /> System health</Link>
        <Link href="/admin/settings" className="super-admin-nav-link"><Settings size={16} /> Platform settings</Link>
        <div className="super-admin-sidebar-bottom"><span className="super-admin-session-dot" /><span><strong>Secure session</strong><small>Server verified</small></span></div>
      </aside>
      <div className="super-admin-main">
      <div className="app-shell">
        <div className="super-admin-topbar">
          <div className="super-admin-topbar-heading"><span className="super-admin-breadcrumb">CONTROL CENTRE</span><span className="super-admin-topbar-title"> / Dashboard</span></div>
          <div className="super-admin-topbar-tools">
            <form className="super-admin-search" action="/super-admin" role="search">
              <Search size={16} aria-hidden="true" />
              <input type="search" name="q" defaultValue={searchValue} placeholder="Search admin tools…" aria-label="Search admin tools" />
              <button type="submit">Search</button>
            </form>
            <Link href="/super-admin/analytics" className="super-admin-ai-link"><BrainCircuit size={16} /> <span>AI Analyser</span></Link>
            <Link href="/super-admin/notifications" className="super-admin-notification-link" aria-label="Notifications, alerts, reports, applications and updates" title="Notifications & updates"><Bell size={18} /><span className="super-admin-notification-dot" aria-hidden="true" /></Link>
            <span className="super-admin-country" aria-label="Ghana"><span className="super-admin-ghana-flag" role="img" aria-label="Ghana flag"><i /><i /><i /><b>★</b></span><strong>GH</strong></span>
          </div>
          <div className="super-admin-topbar-actions"><span className="super-admin-topbar-status"><i /> Secure workspace</span><span className="super-admin-topbar-user"><ShieldCheck size={15} /> {superAdmin.firstName} {superAdmin.surname}</span><SuperAdminSignOutButton /></div>
        </div>
        <header className="admin-dashboard-hero super-admin-dashboard-hero">
          <div className="admin-dashboard-hero-top">
            <span className="admin-dashboard-secure-label"><LockKeyhole size={14} /> Secure administration</span>
          </div>
          <div className="admin-dashboard-hero-content">
            <div className="admin-dashboard-hero-copy">
              <span className="admin-dashboard-eyebrow"><Sparkles size={14} /> PLATFORM CONTROL CENTRE</span>
              <h1>Super Admin <span>Dashboard</span></h1>
              <p>Welcome back, {superAdmin.firstName} {superAdmin.surname}. Manage marketplace operations, privileged access and platform integrity from one secure workspace.</p>
              <div className="admin-dashboard-hero-meta">
                <span><ShieldCheck size={15} /> Super Admin access</span>
                <span><Activity size={15} /> Server-verified session</span>
              </div>
            </div>
            <div className="admin-dashboard-hero-actions">
              <div className="admin-dashboard-role-card">
                <span className="admin-dashboard-role-icon"><ShieldCheck size={21} /></span>
                <span><small>ACTIVE ROLE</small><strong>Super Admin</strong><em>Privileged account</em></span>
              </div>
            </div>
          </div>
          <div className="admin-dashboard-brand-rule" aria-hidden="true"><span /></div>
        </header>
        <section aria-label="Security status" className="admin-dashboard-security-note">
          <span className="admin-dashboard-security-icon"><LockKeyhole size={19} /></span>
          <div><strong>Protected administrative session</strong><p>Access is verified on the server for every page request. Sensitive actions require the appropriate security checks.</p></div>
          <span className="admin-dashboard-live"><i /> Session active</span>
        </section>
        <SuperAdminOverviewMetrics />
        <MetaPixelStatusCard />
        <section aria-labelledby="control-panels-title">
          <div className="admin-dashboard-section-heading">
            <div><span className="admin-dashboard-eyebrow">OPERATIONS & GOVERNANCE</span><h2 id="control-panels-title">Platform control panels</h2><p>Essential tools for secure marketplace oversight.</p></div>
            <span className="admin-dashboard-section-count">{visiblePanels.length} {query ? "matching tools" : "available tools"}</span>
          </div>
          <div className="super-admin-panel-grid">
            {visiblePanels.map(panel => {
              const Icon = panel.icon;
              const available = ["Existing panel", "Read-only", "Security control", "Manual review", "Read-only checks", "Limited write access", "Staging only"].includes(panel.status);
              return <article key={panel.title} className={`admin-dashboard-panel-card${available ? " is-available" : " is-planned"}`}>
                <div className="admin-dashboard-panel-icon"><Icon size={20} /></div>
                <h3>{panel.title}</h3>
                <p className="admin-dashboard-panel-description">{panel.description}</p>
                <div className="admin-dashboard-panel-footer">
                  <span className={`admin-dashboard-panel-status${available ? " available" : ""}`}>{panel.status}</span>
                  {available ? <Link href={panel.href} className="admin-dashboard-panel-link">Open panel <ArrowUpRight size={15} /></Link> : <span className="admin-dashboard-panel-disabled">Not enabled</span>}
                </div>
              </article>;
            })}
            {visiblePanels.length === 0 && <p className="super-admin-no-search-results">No tools match “{searchValue}”. Try a different search term.</p>}
          </div>
        </section>
        <p className="admin-dashboard-footnote">Financial summaries are read-only; reconciliation decisions record a review outcome and do not initiate payouts. Platform settings allow a limited low-stock threshold change. Maintenance mode requires recent MFA and records every change in the audit log.</p>
      </div>
      </div>
    </main>
  );
}
