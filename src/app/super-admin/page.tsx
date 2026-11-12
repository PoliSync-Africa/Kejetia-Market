import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminSignOutButton from "@/components/SuperAdminSignOutButton";
import Image from "next/image";
import { ShieldCheck, Users, Store, Package, ShoppingCart, WalletCards, Megaphone, Settings, ClipboardList, ArrowUpRight, LockKeyhole, Scale, Activity, Sparkles } from "lucide-react";

const panels = [
  { title: "Accounts & staff", description: "Manage staff access, approved permissions and account status.", href: "/admin/staff", icon: Users, status: "Existing panel" },
  { title: "Marketplace finance", description: "Review paid orders, platform fees and seller net totals.", href: "/admin/finance", icon: WalletCards, status: "Read-only" },
  { title: "Advertising", description: "Review advertising submissions and campaign operations.", href: "/admin/advertising", icon: Megaphone, status: "Existing panel" },
  { title: "Order disputes", description: "Review buyer disputes, record decisions and keep unsafe payouts on hold.", href: "/super-admin/disputes", icon: Scale, status: "Existing panel" },
  { title: "Verify sensitive actions", description: "Refresh your password and MFA verification before privileged changes.", href: "/super-admin/step-up", icon: LockKeyhole, status: "Security control" },
  { title: "Orders", description: "Monitor order processing, fulfilment and exceptions.", href: "/admin/orders", icon: ShoppingCart, status: "Panel planned" },
  { title: "Seller applications", description: "Review seller onboarding details and approve or reject applications.", href: "/admin/accounts", icon: Store, status: "Existing panel" },
  { title: "Products & inventory", description: "Oversee listings, categories, discounts and moderation.", href: "/admin/products", icon: Package, status: "Panel planned" },
  { title: "Audit & security", description: "Review privileged actions and access-control events.", href: "/admin/audit-logs", icon: ClipboardList, status: "Panel planned" },
  { title: "Platform settings", description: "Manage approved marketplace policies and configuration.", href: "/admin/settings", icon: Settings, status: "Panel planned" }
];

export default async function SuperAdminDashboardPage() {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) redirect("/super-admin/login");

  return (
    <main className="app-page">
      <div className="app-shell">
        <header className="admin-dashboard-hero super-admin-dashboard-hero">
          <div className="admin-dashboard-hero-top">
            <Link href="/" className="admin-dashboard-brand" aria-label="Kejetia Market homepage">
              <Image src="/kejetia-logo-square-512.png" alt="" aria-hidden="true" width={48} height={48} priority />
              <span className="admin-dashboard-brand-copy">
                <strong><span>KEJETIA</span> MARKET</strong>
                <small>ONLINE SHOPPING MALL</small>
              </span>
            </Link>
            <span className="admin-dashboard-secure-label"><LockKeyhole size={14} /> Secure administration</span>
          </div>
          <div className="admin-dashboard-hero-content">
            <div className="admin-dashboard-hero-copy">
              <span className="admin-dashboard-eyebrow"><Sparkles size={14} /> PLATFORM CONTROL CENTRE</span>
              <h1>Super Admin <span>Dashboard</span></h1>
              <p>Welcome back, ${superAdmin.firstName} ${superAdmin.surname}. Manage marketplace operations, privileged access and platform integrity from one secure workspace.</p>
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
              <SuperAdminSignOutButton />
            </div>
          </div>
          <div className="admin-dashboard-brand-rule" aria-hidden="true"><span /></div>
        </header>
        <section aria-label="Security status" className="admin-dashboard-security-note">
          <span className="admin-dashboard-security-icon"><LockKeyhole size={19} /></span>
          <div><strong>Protected administrative session</strong><p>Access is verified on the server for every page request. Sensitive actions require the appropriate security checks.</p></div>
          <span className="admin-dashboard-live"><i /> Session active</span>
        </section>
        <section aria-labelledby="control-panels-title">
          <div className="admin-dashboard-section-heading">
            <div><span className="admin-dashboard-eyebrow">OPERATIONS & GOVERNANCE</span><h2 id="control-panels-title">Platform control panels</h2><p>Essential tools for secure marketplace oversight.</p></div>
            <span className="admin-dashboard-section-count">{panels.filter(panel => panel.status === "Existing panel" || panel.status === "Read-only" || panel.status === "Security control").length} available tools</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 245px), 1fr))", gap: 14 }}>
            {panels.map(panel => {
              const Icon = panel.icon;
              const available = panel.status === "Existing panel" || panel.status === "Read-only" || panel.status === "Security control";
              return <article key={panel.title} className={`admin-dashboard-panel-card${available ? " is-available" : " is-planned"}`}>
                <div className="admin-dashboard-panel-icon"><Icon size={20} /></div>
                <h3 style={{ marginBottom: 7 }}>{panel.title}</h3>
                <p className="admin-dashboard-panel-description">{panel.description}</p>
                <div className="admin-dashboard-panel-footer">
                  <span className={`admin-dashboard-panel-status${available ? " available" : ""}`}>{panel.status}</span>
                  {available ? <Link href={panel.href} className="admin-dashboard-panel-link">Open panel <ArrowUpRight size={15} /></Link> : <span className="admin-dashboard-panel-disabled">Not enabled</span>}
                </div>
              </article>;
            })}
          </div>
        </section>
        <p className="admin-dashboard-footnote">Seller applications can be reviewed from the dedicated panel. Planned panels remain unavailable until their APIs, permissions and audit logging are implemented and tested.</p>
      </div>
    </main>
  );
}
