"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, UserPlus, UserX, UserCheck } from "lucide-react";

type Permission = "advertising:review" | "orders:read" | "products:read" | "settings:read" | "finance:read" | "audit:read";
type Staff = { id: string; firstName: string; surname: string; email: string | null; phone: string | null; staffPermissions: Permission[]; suspended: boolean; legacyAdmin?: boolean; createdAt?: string | null; lastSeenAt?: string | null };

const permissionLabels: Record<Permission, string> = {
  "advertising:review": "Advertising review",
  "orders:read": "Read orders & fulfilment",
  "products:read": "Read products & inventory",
  "settings:read": "Read platform settings",
  "finance:read": "Read marketplace finance",
  "audit:read": "Read audit & security logs"
};

export default function StaffManagementPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selected, setSelected] = useState<Permission[]>(["advertising:review"]);
  const [form, setForm] = useState({ firstName: "", surname: "", email: "", phone: "", password: "" });
  const [createReason, setCreateReason] = useState("");
  const [message, setMessage] = useState("Loading staff accounts…");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/super-admin/staff", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "Unable to load staff accounts."); return; }
    setStaff(data.staff || []);
    setPermissions(data.permissions || []);
    setMessage("");
  }
  useEffect(() => { void load(); }, []);

  async function createStaff(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, permissions: selected, reason: createReason }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Staff account could not be created.");
      setForm({ firstName: "", surname: "", email: "", phone: "", password: "" });
      setCreateReason("");
      setSelected(["advertising:review"]); setMessage("Staff account created. Share the initial password securely and do not send it in an ordinary message.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Staff account could not be created."); }
    finally { setBusy(false); }
  }

  async function act(person: Staff, action: "suspend" | "restore") {
    const reason = window.prompt(`Reason for ${action === "suspend" ? "suspending" : "restoring"} ${person.firstName} ${person.surname} (at least 10 characters):`);
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter a reason of at least 10 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/staff", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: person.id, action, reason: reason.trim() }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Action failed.");
      setMessage(action === "suspend" ? "Staff access suspended and existing sessions revoked." : "Staff access restored.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Action failed."); }
    finally { setBusy(false); }
  }

  async function reassignLegacyAdmin(person: Staff) {
    const confirmed = window.confirm(`Reassign legacy admin account for ${person.firstName} ${person.surname} to a limited staff account? This will revoke existing sessions and will not grant super-admin access.`);
    if (!confirmed) return;
    const raw = window.prompt("Enter one or more approved permissions, separated by commas:", "advertising:review");
    if (raw === null) return;
    const reason = window.prompt("Reason for legacy admin reassignment (at least 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter a reason of at least 10 characters."); return; }
    const chosen = raw.split(",").map(value => value.trim()).filter(Boolean) as Permission[];
    if (!chosen.length || chosen.some(value => !permissions.includes(value))) { setMessage("Choose only the approved permission."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/staff", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: person.id, action: "reassign_legacy_admin", permissions: chosen, reason: reason.trim() }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Legacy account reassignment failed.");
      setMessage("Legacy admin account reassigned to limited staff access; existing sessions were revoked."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Legacy account reassignment failed."); }
    finally { setBusy(false); }
  }

  async function savePermissions(person: Staff) {
    const raw = window.prompt("Enter one or more approved permissions, separated by commas:", person.staffPermissions.join(", "));
    if (raw === null) return;
    const chosen = raw.split(",").map(value => value.trim()).filter(Boolean) as Permission[];
    if (!chosen.length || chosen.some(value => !permissions.includes(value))) { setMessage("Choose one or more permissions from the approved list."); return; }
    const reason = window.prompt("Reason for changing staff permissions (at least 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter a reason of at least 10 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/staff", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: person.id, action: "permissions", permissions: chosen, reason: reason.trim() }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Permission update failed.");
      setMessage("Staff permissions updated."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Permission update failed."); }
    finally { setBusy(false); }
  }

  return <main className="app-page"><div className="app-shell">
        <AdminWorkspaceBrand />
    <Link href="/account" className="back-link"><ArrowLeft size={16} /> Account</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / ACCESS CONTROL</span><h1>Staff access management</h1><p>Create individual staff accounts and grant only the permissions required for their duties. Staff cannot create accounts or grant privileges.</p></div><span className="account-role"><ShieldCheck size={15} /> Super admin only</span></div>
    {message && <div className="form-message" role="status">{message}</div>}
    <section className="dashboard-card" style={{ marginBottom: 20 }}>
      <div className="card-heading"><UserPlus /><div><h2>Create staff account</h2><p>Use a unique account and a strong initial password of at least 12 characters.</p></div></div>
      <form className="form-stack" onSubmit={createStaff}>
        <div className="form-grid"><label>First name<input required maxLength={60} value={form.firstName} onChange={e => setForm({...form, firstName:e.target.value})} /></label><label>Surname<input required maxLength={60} value={form.surname} onChange={e => setForm({...form, surname:e.target.value})} /></label></div>
        <div className="form-grid"><label>Email<input type="email" value={form.email} onChange={e => setForm({...form, email:e.target.value})} /></label><label>Phone<input type="tel" value={form.phone} onChange={e => setForm({...form, phone:e.target.value})} /></label></div>
        <label>Initial password<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={form.password} onChange={e => setForm({...form, password:e.target.value})} /></label>
        <label>Reason for creating this staff account (at least 10 characters)<textarea required minLength={10} maxLength={300} value={createReason} onChange={e => setCreateReason(e.target.value)} /></label>
        <fieldset className="form-stack"><legend>Permissions</legend>{permissions.map(permission => <label key={permission} className="legal-consent"><input type="checkbox" checked={selected.includes(permission)} onChange={e => setSelected(current => e.target.checked ? [...current, permission] : current.filter(item => item !== permission))} /><span>{permissionLabels[permission] || permission}</span></label>)}</fieldset>
        <button className="button button-primary" disabled={busy || selected.length === 0}><UserPlus size={16} /> {busy ? "Please wait…" : "Create staff account"}</button>
      </form>
    </section>
    <section className="dashboard-card"><div className="card-heading"><ShieldCheck /><div><h2>Staff accounts</h2><p>{staff.length} accounts · maximum 200 shown</p></div></div>
      {staff.length === 0 ? <div className="loading-card">No staff accounts found.</div> : <div className="advertise-status-list">{staff.map(person => <div className="advertise-review-item" key={person.id}><div><b>{person.firstName} {person.surname}</b><p>{person.email || person.phone || "No contact details"}</p><small>{person.legacyAdmin ? "Legacy admin · blocked pending review" : `Permissions: ${person.staffPermissions.map(p => permissionLabels[p] || p).join(", ") || "None"}`} · {person.suspended ? "Suspended" : "Active"}</small></div><div className="advertise-review-actions">{person.legacyAdmin ? <button type="button" className="button button-primary" disabled={busy} onClick={() => reassignLegacyAdmin(person)}>Reassign as staff</button> : <><button type="button" className="button button-soft" disabled={busy || person.suspended} onClick={() => savePermissions(person)}>Edit permissions</button>{person.suspended ? <button type="button" className="button button-primary" disabled={busy} onClick={() => act(person, "restore")}><UserCheck size={16} /> Restore</button> : <button type="button" className="button button-soft" disabled={busy} onClick={() => act(person, "suspend")}><UserX size={16} /> Suspend</button>}</>}</div></div>)}</div>}
    </section>
  </div></main>;
}
