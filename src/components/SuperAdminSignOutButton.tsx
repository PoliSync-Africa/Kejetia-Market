"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export default function SuperAdminSignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/super-admin/auth/signout", { method: "POST", cache: "no-store" });
    } finally {
      router.replace("/super-admin/login");
      router.refresh();
    }
  }

  return (
    <button type="button" onClick={signOut} disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #d9ded6", borderRadius: 9, background: "#fff", padding: "10px 13px", color: "#39443b", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
      <LogOut size={16} /> {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
