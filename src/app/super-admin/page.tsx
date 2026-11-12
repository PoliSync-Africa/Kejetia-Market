import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminSignOutButton from "@/components/SuperAdminSignOutButton";
import { ShieldCheck, Users, Store, Package, ShoppingCart, WalletCards, Megaphone, Settings, ClipboardList, ArrowUpRight, LockKeyhole, Scale } from "lucide-react";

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
        <div className="page-title" style={{ alignItems: "flex-start", gap: 20 }}>
          <div>
            <span className="section-kicker">KEJETIA MARKET / PLATFORM CONTROL</span>
            <h1>Super Admin dashboard</h1>
            <p>Central oversight for Kejetia Market Online Shopping Mall. Sensitive operations remain protected by the separate server-side Super Admin identity and session.</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className="account-role" style={{ display: "inline-flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" }}><ShieldCheck size={15} /> Super Admin</span>
            <SuperAdminSignOutButton />
          </div>
        </div>
        <section aria-label="Security status" style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: 16, border: "1px solid #d8e6d9", background: "#f3f8f2", borderRadius: 12, marginBottom: 24 }}>
          <LockKeyhole size={20} />
          <div><strong>Privileged session</strong><p style={{ margin: "5px 0 0", color: "#59665b", lineHeight: 1.6 }}>Signed in as {superAdmin.firstName} {superAdmin.surname}. Dashboard access is checked on the server for every page request.</p></div>
        </section>
        <section aria-labelledby="control-panels-title">
          <div style={{ display: "flex", alignItems: "end", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
            <div><h2 id="control-panels-title" style={{ marginBottom: 5 }}>Platform control panels</h2><p style={{ margin: 0, color: "#70766f" }}>Open an available panel or review the planned areas.</p></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 245px), 1fr))", gap: 14 }}>
            {panels.map(panel => {
              const Icon = panel.icon;
              const available = panel.status === "Existing panel" || panel.status === "Read-only" || panel.status === "Security control";
              return <article key={panel.title} style={{ background: "#fff", border: "1px solid #e9e4da", borderRadius: 13, padding: 18, display: "flex", flexDirection: "column", minHeight: 185 }}>
                <div style={{ width: 40, height: 40, borderRadius: 11, display: "grid", placeItems: "center", background: "#f2f5ef", color: "#285944", marginBottom: 14 }}><Icon size={20} /></div>
                <h3 style={{ marginBottom: 7 }}>{panel.title}</h3>
                <p style={{ color: "#70766f", lineHeight: 1.6, marginBottom: 16, flex: 1 }}>{panel.description}</p>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 11, color: available ? "#285944" : "#70766f", background: available ? "#edf5ed" : "#f3f1ed", padding: "5px 8px", borderRadius: 20 }}>{panel.status}</span>
                  {available ? <Link href={panel.href} style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#285944", fontWeight: 700, fontSize: 12 }}>Open <ArrowUpRight size={15} /></Link> : <span style={{ fontSize: 12, color: "#85897e" }}>Not enabled</span>}
                </div>
              </article>;
            })}
          </div>
        </section>
        <p style={{ marginTop: 22, color: "#70766f", fontSize: 12, lineHeight: 1.6 }}>Seller applications can now be reviewed from the dedicated panel. Other planned panels remain unavailable until their APIs, permissions and audit logging are implemented and tested.</p>
      </div>
    </main>
  );
}
