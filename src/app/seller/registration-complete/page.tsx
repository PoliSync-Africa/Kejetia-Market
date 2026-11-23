"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Clock3, ShieldCheck } from "lucide-react";

type ConfirmationState = "loading" | "confirmed" | "error";

export default function SellerRegistrationCompletePage() {
  const [shopName, setShopName] = useState("");
  const [confirmationState, setConfirmationState] = useState<ConfirmationState>("loading");

  useEffect(() => {
    let active = true;

    async function confirmSavedApplication() {
      try {
        const response = await fetch("/api/seller/onboard", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const data = await response.json().catch(() => ({}));
        if (!active) return;

        if (!response.ok || data.status !== "pending" || typeof data.storeName !== "string" || !data.storeName.trim()) {
          setConfirmationState("error");
          return;
        }

        setShopName(data.storeName.trim().slice(0, 100));
        setConfirmationState("confirmed");
      } catch {
        if (active) setConfirmationState("error");
      }
    }

    void confirmSavedApplication();
    return () => { active = false; };
  }, []);

  if (confirmationState === "loading") {
    return (
      <main className="app-page">
        <div className="app-shell">
          <section className="account-card seller-registration-success" style={{ maxWidth: 660, margin: "40px auto" }} aria-live="polite">
            <p className="muted">Confirming that your vendor application was saved securely…</p>
          </section>
        </div>
      </main>
    );
  }

  if (confirmationState === "error") {
    return (
      <main className="app-page">
        <div className="app-shell">
          <section className="account-card seller-registration-success" style={{ maxWidth: 660, margin: "40px auto" }}>
            <div className="seller-success-icon"><ShieldCheck size={30} /></div>
            <h1>We could not confirm your application yet</h1>
            <p className="muted">We will only show registration success after the saved application is confirmed. Open Vendor Centre to check your application status, or try again shortly.</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 24 }}>
              <Link className="button button-primary" href="/seller">Vendor Centre</Link>
              <Link className="button button-soft" href="/seller/onboarding">Return to registration</Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="app-page">
      <div className="app-shell">
        <section className="account-card seller-registration-success" style={{ maxWidth: 660, margin: "40px auto" }}>
          <div className="seller-progress-meta"><span>Registration complete</span><span>100% complete</span></div>
          <div className="seller-progress-track" role="progressbar" aria-label="Vendor registration complete" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}><span style={{ width: "100%" }} /></div>
          <div className="seller-success-icon"><Check size={30} /></div>
          <span className="section-kicker">WELCOME TO KEJETIA ONLINE MALL</span>
          <h1>Your shop has been successfully created</h1>
          <p className="muted">Your shop <strong>{shopName}</strong> has been saved, and your vendor registration has been received.</p>
          <div className="seller-review-steps">
            <span className="seller-review-step is-complete"><Check size={15} /> Registration completed</span>
            <span className="seller-review-step is-current"><Clock3 size={15} /> Verification in progress</span>
            <span className="seller-review-step"><ShieldCheck size={15} /> Vendor access after approval</span>
          </div>
          <div style={{ padding: "18px 20px", margin: "22px 0", background: "#fff1e8", border: "1px solid rgba(255,90,0, 0.24)", borderRadius: 12, textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9, fontWeight: 800, color: "var(--brand-orange-contrast)" }}><Clock3 size={18} /> Estimated review time: 5 business days</div>
            <p style={{ margin: "10px 0 0", color: "#202a24", lineHeight: 1.6 }}>Our team will review your vendor details and identity documents. Your application remains pending until a reviewer makes a decision. You can publish products only after your vendor account is approved.</p>
          </div>
          <p className="muted">A confirmation email will be sent to your verified email address. Check your inbox and spam folder for updates.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 24 }}>
            <Link className="button button-primary" href="/seller">Vendor Centre</Link>
            <Link className="button button-soft" href="/">Return to marketplace</Link>
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 28 }}>© {new Date().getFullYear()} Kejetia Online Mall · <Link href="/seller/register">Vendor Centre</Link></p>
        </section>
      </div>
    </main>
  );
}
