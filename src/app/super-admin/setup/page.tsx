"use client";

import Link from "next/link";
import { ShieldCheck, TerminalSquare } from "lucide-react";

export default function SuperAdminSetupPage() {
  return (
    <main className="app-page kj-auth-screen" style={{ minHeight: "calc(100vh - 120px)", display: "grid", placeItems: "center", padding: "32px 16px" }}>
      <section style={{ width: "100%", maxWidth: 560, background: "#fff", border: "1px solid #e9e4da", borderRadius: 18, padding: 28, boxShadow: "0 16px 45px rgba(35,43,34,.08)" }}>
        <div style={{ width: 48, height: 48, borderRadius: 14, background: "#285944", color: "#fff", display: "grid", placeItems: "center", marginBottom: 20 }}>
          <ShieldCheck size={25} />
        </div>
        <span className="section-kicker">KEJETIA MARKET / RESTRICTED PROVISIONING</span>
        <h1 style={{ fontSize: 27, margin: "10px 0" }}>Super Admin setup is server-only</h1>
        <p style={{ color: "#70766f", lineHeight: 1.65 }}>
          For security, Super Admin accounts cannot be created from this browser page. Initial provisioning must be run by an authorized operator in the production service shell.
        </p>
        <div style={{ background: "#f5f6f3", border: "1px solid #e0e5dc", borderRadius: 10, padding: 16, margin: "18px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#285944", fontWeight: 700, marginBottom: 10 }}>
            <TerminalSquare size={18} /> Render Shell command
          </div>
          <code style={{ display: "block", padding: 12, background: "#202820", color: "#fff", borderRadius: 8, overflowX: "auto" }}>npm run super-admin:bootstrap</code>
        </div>
        <ol style={{ color: "#4f574f", lineHeight: 1.8, paddingLeft: 22 }}>
          <li>Configure <code>SUPER_ADMIN_MFA_ENCRYPTION_KEY</code> and <code>SUPER_ADMIN_BOOTSTRAP_SECRET</code> in the Render service environment.</li>
          <li>Open the deployed service&apos;s restricted Shell and run the command above.</li>
          <li>Enter the setup key and new password only at the hidden terminal prompts. They are not sent to a browser or HTTP endpoint.</li>
          <li>After the script confirms creation, remove <code>SUPER_ADMIN_BOOTSTRAP_SECRET</code> from Render.</li>
          <li>Open the <Link href="/super-admin/login" style={{ color: "#285944", fontWeight: 700 }}>Super Admin sign-in page</Link> and complete authenticator enrollment.</li>
        </ol>
        <p style={{ color: "#70766f", fontSize: 12, lineHeight: 1.6, marginTop: 18 }}>
          Provisioning is one-time. The script refuses to create a second separate Super Admin account. Never place the bootstrap key, MFA encryption key, or password in source control, browser forms, logs, or chat.
        </p>
      </section>
    </main>
  );
}
