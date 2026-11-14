"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowUpRight, Building2, ShieldCheck, Package, ShoppingCart, WalletCards, Settings, ClipboardList } from "lucide-react";

type AdminAccount = {
  firstName?: string;
  surname?: string;
  role?: string;
  staffPermissions?: string[];
};

export default function AdminDashboardPage() {
  const router = useRouter();
  const [account, setAccount] = useState<AdminAccount | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      try {
        const privilegedResponse = await fetch("/api/super-admin/auth/me", { cache: "no-store" });
        const privilegedData = privilegedResponse.ok ? await privilegedResponse.json().catch(() => ({})) : {};
        if (privilegedData.authenticated === true) {
          router.replace("/super-admin");
          return;
        }

        const response = await fetch("/api/auth/me", { cache: "no-store" });
        const data = response.ok ? await response.json().catch(() => ({})) : {};
        if (!active) return;
        if (data.user?.role !== "staff") {
          router.replace("/account");
          return;
        }
        setAccount(data.user);
      } catch {
        if (active) router.replace("/account");
      } finally {
        if (active) setChecking(false);
      }
    }
    void verifySession();
    return () => { active = false; };
  }, [router]);

  const permissions = account?.staffPermissions ?? [];
  const panels = [
    ...(permissions.includes("advertising:review")
      ? [{
          title: "Advertising review",
          description: "Review business applications and submitted campaigns assigned to your account.",
          href: "/admin/advertising",
          icon: Building2
        }]
      : []),
    ...(permissions.includes("orders:read")
      ? [{ title: "Orders & fulfilment", description: "Review order status, fulfilment and delivery exceptions.", href: "/admin/orders", icon: ShoppingCart }]
      : []),
    ...(permissions.includes("products:read")
      ? [{ title: "Products & inventory", description: "Review product listings, stock levels and moderation status.", href: "/admin/products", icon: Package }]
      : []),
    ...(permissions.includes("settings:read")
      ? [{ title: "Platform settings", description: "View current marketplace policies and operational settings.", href: "/admin/settings", icon: Settings }]
      : []),
    ...(permissions.includes("finance:read")
      ? [{ title: "Marketplace finance", description: "View ledger totals and the configured platform commission.", href: "/admin/finance", icon: WalletCards }]
      : []),
    ...(permissions.includes("audit:read")
      ? [{ title: "Audit & security", description: "Review recorded privileged actions and security events.", href: "/admin/audit-logs", icon: ClipboardList }]
      : [])
  ];

  return (
    <main className="app-page admin-dashboard-orange">
      <div className="app-shell">
        <header className="admin-dashboard-hero">
          <div className="admin-dashboard-hero-top">
            <span className="admin-dashboard-secure-label"><ShieldCheck size={14} /> Secure administration</span>
          </div>
          <div className="admin-dashboard-hero-content">
            <div className="admin-dashboard-hero-copy">
              <span className="admin-dashboard-eyebrow"><Activity size={14} /> ADMIN WORKSPACE</span>
              <h1>Admin <span>Dashboard</span></h1>
              <p>{account ? `Welcome back${account.firstName ? `, ${account.firstName}` : ""}${account.surname ? ` ${account.surname}` : ""}. Open the administrative tools assigned to your account.` : "Your secure workspace for assigned marketplace administration tasks."}</p>
              <div className="admin-dashboard-hero-meta">
                <span><ShieldCheck size={15} /> Staff access</span>
                <span><Activity size={15} /> Session verified</span>
              </div>
            </div>
          </div>
          <div className="admin-dashboard-brand-rule" aria-hidden="true"><span /></div>
        </header>

        <section aria-labelledby="admin-tools-title">
          <div className="admin-dashboard-section-heading">
            <div>
              <span className="admin-dashboard-eyebrow">YOUR WORKSPACE</span>
              <h2 id="admin-tools-title">Assigned tools</h2>
              <p>Only tools granted to your staff account are shown here.</p>
            </div>
            <span className="admin-dashboard-section-count">{panels.length} available {panels.length === 1 ? "tool" : "tools"}</span>
          </div>
          {checking ? (
            <div className="dashboard-card" role="status">Verifying your administrative session…</div>
          ) : panels.length ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 245px), 1fr))", gap: 14 }}>
              {panels.map(panel => {
                const Icon = panel.icon;
                return (
                  <article key={panel.href} className="admin-dashboard-panel-card is-available">
                    <div className="admin-dashboard-panel-icon"><Icon size={20} /></div>
                    <h3 style={{ marginBottom: 7 }}>{panel.title}</h3>
                    <p className="admin-dashboard-panel-description">{panel.description}</p>
                    <div className="admin-dashboard-panel-footer">
                      <span className="admin-dashboard-panel-status available">Permission granted</span>
                      <Link href={panel.href} className="admin-dashboard-panel-link">Open tool <ArrowUpRight size={15} /></Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="dashboard-card">
              <h3>No tools assigned yet</h3>
              <p>Your account does not currently have any dashboard tools assigned. Contact the Super Admin if you believe you need access.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
