"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export default function SuperAdminSignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/auth/signout", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Sign-out could not be confirmed.");
      router.replace("/super-admin/login");
      router.refresh();
    } catch {
      setMessage("Could not confirm sign-out. Please refresh and try again.");
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", justifyItems: "end", gap: 4 }}>
      <button type="button" onClick={signOut} disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #c85b17", borderRadius: 9, background: "#c85b17", padding: "10px 13px", color: "#fff", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
        <LogOut size={16} /> {busy ? "Signing out…" : "Sign out"}
      </button>
      {message && <span role="alert" style={{ color: "#a52b2b", fontSize: 11 }}>{message}</span>}
    </div>
  );
}
