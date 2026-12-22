"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowLeft, CheckCircle2, Clock3, Database, RefreshCw, ShieldCheck, XCircle } from "lucide-react";

type HealthPayload = {
  status?: "ok" | "degraded";
  service?: string;
  timestamp?: string;
  checks?: {
    database?: "reachable" | "unreachable" | "not_configured";
    payments?: { paystack?: "configured" | "partial" | "not_configured"; flutterwave?: "configured" | "partial" | "not_configured" };
    messaging?: { email?: "configured" | "partial" | "not_configured"; sms?: "configured" | "partial" | "not_configured" };
    objectStorage?: "configured" | "partial" | "not_configured";
    ai?: { gemini?: "configured" | "partial" | "not_configured" };
  };
  scope?: string;
  code?: "SUPER_ADMIN_AUTH_REQUIRED" | "RECENT_MFA_REQUIRED";
  error?: string;
};

type HealthState = "loading" | "healthy" | "degraded" | "unreachable" | "authentication-required" | "reauthentication-required";

function formatTimestamp(value?: string) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
}

export default function SystemHealthClient() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [state, setState] = useState<HealthState>("loading");
  const [message, setMessage] = useState("Checking database and dependency configuration…");

  const checkHealth = useCallback(async () => {
    setState("loading");
    setMessage("Checking database and dependency configuration…");
    try {
      const response = await fetch("/api/super-admin/system-health", { cache: "no-store", headers: { Accept: "application/json" } });
      const payload = await response.json() as HealthPayload;
      setHealth(payload);
      if (response.status === 403 && payload.code === "SUPER_ADMIN_AUTH_REQUIRED") {
        setState("authentication-required");
        setMessage("Your Super Admin session is missing or expired. Sign in again to access system diagnostics.");
        return;
      }
      if (response.status === 403 && payload.code === "RECENT_MFA_REQUIRED") {
        setState("reauthentication-required");
        setMessage("Recent MFA verification is required. Complete step-up verification, then run the checks again.");
        return;
      }
      if (response.ok && payload.status === "ok" && payload.checks?.database === "reachable") {
        setState("healthy");
        setMessage("The database is reachable. Dependency rows below report configuration presence, not provider uptime.");
      } else {
        setState("degraded");
        setMessage("One or more checks are degraded. Review the individual results and application logs.");
      }
    } catch {
      setHealth(null);
      setState("unreachable");
      setMessage("The health endpoint could not be reached. This does not identify the underlying cause.");
    }
  }, []);

  useEffect(() => { void checkHealth(); }, [checkHealth]);

  const statusLabel = state === "healthy" ? "Healthy" : state === "degraded" ? "Degraded" : state === "unreachable" ? "Check failed" : state === "authentication-required" ? "Sign-in required" : state === "reauthentication-required" ? "MFA required" : "Checking";
  const StatusIcon = state === "healthy" ? CheckCircle2 : state === "degraded" ? AlertTriangle : state === "unreachable" ? XCircle : state === "authentication-required" || state === "reauthentication-required" ? ShieldCheck : Clock3;

  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / OPERATIONS</span>
            <h1>System health</h1>
            <p>Read-only database and dependency-configuration diagnostics.</p>
          </div>
          <span className="account-role"><ShieldCheck size={15} /> Super Admin only</span>
        </div>

        <section className="dashboard-card" aria-live="polite" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span className="admin-dashboard-panel-icon"><Activity size={22} /></span>
              <div>
                <span className="section-kicker">CURRENT CHECK</span>
                <h2 style={{ margin: "4px 0" }}>{statusLabel}</h2>
                <p style={{ margin: 0 }}>{message}</p>
                {state === "authentication-required" && <p style={{ margin: "8px 0 0" }}><Link href="/super-admin/login">Sign in to Super Admin</Link></p>}{state === "reauthentication-required" && <p style={{ margin: "8px 0 0" }}><Link href="/super-admin/step-up">Complete MFA verification</Link></p>}
              </div>
            </div>
            <button type="button" onClick={() => void checkHealth()} disabled={state === "loading"}>
              <RefreshCw size={15} /> {state === "loading" ? "Checking…" : "Run checks"}
            </button>
          </div>
        </section>

        <div className="metric-grid" style={{ marginBottom: 18 }}>
          <div className="metric-card">
            <Database />
            <span>Primary database</span>
            <strong>{health?.checks?.database === "reachable" ? "Reachable" : health?.checks?.database === "not_configured" ? "Not configured" : health?.checks?.database === "unreachable" ? "Unreachable" : state === "loading" ? "Checking…" : "Unknown"}</strong>
          </div>
          <div className="metric-card">
            <Activity />
            <span>Health endpoint</span>
            <strong>{state === "loading" ? "Checking…" : state === "unreachable" ? "Unavailable" : state === "authentication-required" || state === "reauthentication-required" ? "Access restricted" : health ? "Responding" : "Unknown"}</strong>
          </div>
          <div className="metric-card">
            <Clock3 />
            <span>Last check timestamp</span>
            <strong style={{ fontSize: "0.95rem" }}>{formatTimestamp(health?.timestamp)}</strong>
          </div>
        </div>

        <section className="dashboard-card">
          <h2>Monitoring coverage</h2>
          <p>{health?.scope || "Dependency configuration and database reachability only; external provider health is not actively probed."}</p>
          <p><strong>Service:</strong> {health?.service || "No response"}</p>
          <h3>Dependency configuration</h3>
          <p><strong>Paystack:</strong> {health?.checks?.payments?.paystack || "Unknown"} · <strong>Flutterwave:</strong> {health?.checks?.payments?.flutterwave || "Unknown"}</p>
          <p><strong>Email:</strong> {health?.checks?.messaging?.email || "Unknown"} · <strong>SMS:</strong> {health?.checks?.messaging?.sms || "Unknown"}</p>
          <p><strong>Object storage:</strong> {health?.checks?.objectStorage || "Unknown"} · <strong>Gemini AI:</strong> {health?.checks?.ai?.gemini || "Unknown"}</p>
          <p><StatusIcon size={16} style={{ display: "inline", verticalAlign: "text-bottom", marginRight: 6 }} /> <strong>Latest result:</strong> {statusLabel}</p>
        </section>
      </div>
    </main>
  );
}
