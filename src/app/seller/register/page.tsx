"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole,
  Mail, ShieldCheck, Store, UserRound,
} from "lucide-react";

type Mode = "signin" | "signup";
type AccountUser = {
  firstName: string;
  surname?: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  sellerStatus?: string | null;
};

const SELLER_RETURN = "/seller/register?continue=seller";

export default function SellerRegisterPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [loadingSession, setLoadingSession] = useState(true);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success" | "info">("info");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setMode(params.get("mode") === "signup" ? "signup" : "signin");
    if (params.get("continue") === "seller") {
      setMessage("Sign in to your Kejetia account to continue setting up your seller shop.");
      setMessageType("info");
    }

    let active = true;
    async function loadSession() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        setUser(response.ok && data.authenticated === true && data.user ? data.user as AccountUser : null);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoadingSession(false);
      }
    }
    void loadSession();
    return () => { active = false; };
  }, []);

  function switchMode(nextMode: Mode) {
    setMode(nextMode);
    setMessage("");
    setMessageType("info");
    const url = new URL(window.location.href);
    url.searchParams.set("mode", nextMode);
    window.history.replaceState({}, "", url.toString());
  }

  function continueToSellerSetup(account: AccountUser) {
    if (account.role === "seller") {
      window.location.assign("/seller");
      return;
    }
    if (account.role === "buyer") {
      window.location.assign("/seller/onboarding");
      return;
    }
    setMessage("This account type cannot register as a seller. Sign in with your buyer account instead.");
    setMessageType("error");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageType("info");

    try {
      const response = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await response.json().catch(() => ({}));
      if (data.requiresEmailVerification === true) {
        window.location.assign(
          "/verify-email?email=" + encodeURIComponent(data.email || identifier) +
          "&returnTo=" + encodeURIComponent(SELLER_RETURN),
        );
        return;
      }
      if (!response.ok) {
        setMessage(data.error || "Sign in failed. Check your email or phone and password.");
        setMessageType("error");
        return;
      }
      if (!data.user) {
        setMessage("We couldn’t confirm your account. Please try again.");
        setMessageType("error");
        return;
      }
      setUser(data.user as AccountUser);
      continueToSellerSetup(data.user as AccountUser);
    } catch {
      setMessage("We could not reach the account service. Check your connection and try again.");
      setMessageType("error");
    } finally {
      setBusy(false);
    }
  }

  async function useDifferentAccount() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/signout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(data.error || "Could not switch accounts.");
      setUser(null);
      setPassword("");
      setIdentifier("");
      setMode("signin");
      setMessage("You are signed out. Sign in with the Kejetia account you want to use for selling.");
      setMessageType("info");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not switch accounts. Please try again.");
      setMessageType("error");
    } finally {
      setBusy(false);
    }
  }

  if (loadingSession) {
    return (
      <main className="app-page seller-auth-page">
        <div className="app-shell seller-auth-shell">
          <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market</Link>
          <section className="seller-auth-card seller-auth-loading" role="status" aria-live="polite">
            <span className="seller-auth-logo"><Store size={24} /></span>
            <h1>Welcome to Kejetia</h1>
            <p className="muted">Checking your account…</p>
          </section>
        </div>
      </main>
    );
  }

  if (user) {
    const status = String(user.sellerStatus || "").toLowerCase();
    const sellerAlreadyStarted = user.role === "seller" && ["pending", "approved", "suspended"].includes(status);
    return (
      <main className="app-page seller-auth-page">
        <div className="app-shell seller-auth-shell">
          <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market Online Shopping Mall</Link>
          <div className="seller-auth-layout">
            <section className="seller-auth-promo">
              <span className="seller-auth-logo"><Store size={25} /></span>
              <span className="seller-auth-kicker">SELL ON KEJETIA</span>
              <h1>Your shop starts with your Kejetia account.</h1>
              <p>Use one account to manage your marketplace profile and seller journey. You don’t need a second account if you already shop with Kejetia.</p>
              <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>Keep your existing buyer profile and sign-in</span></div>
              <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>Set up your shop after signing in</span></div>
            </section>
            <section className="seller-auth-card">
              <span className="seller-auth-kicker">YOUR KEJETIA ACCOUNT</span>
              <div className="seller-auth-user-icon"><UserRound size={27} /></div>
              <h2>{sellerAlreadyStarted ? "Welcome back" : "You’re already signed in"}</h2>
              <p className="muted">Continue as <strong>{user.firstName} {user.surname || ""}</strong>{user.email ? <> ({user.email})</> : ""}.</p>
              {sellerAlreadyStarted && <p className="seller-auth-status"><ShieldCheck size={17} /> Seller status: {status}</p>}
              <button className="button button-primary full" type="button" disabled={busy} onClick={() => continueToSellerSetup(user)}>
                {sellerAlreadyStarted ? "Open Seller Centre" : "Continue to seller setup"} <ArrowRight size={17} />
              </button>
              <button className="button button-soft full" type="button" disabled={busy} onClick={useDifferentAccount}>Use a different account</button>
              <p className="seller-auth-small">Your existing sign-in—including a Google-authenticated buyer session—will be reused. We will not create a duplicate account.</p>
              {message && <p className={messageType === "error" ? "form-message" : "seller-auth-message"} role="status">{message}</p>}
            </section>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="app-page seller-auth-page">
      <div className="app-shell seller-auth-shell">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market Online Shopping Mall</Link>
        <div className="seller-auth-layout">
          <section className="seller-auth-promo">
            <span className="seller-auth-logo"><Store size={25} /></span>
            <span className="seller-auth-kicker">SELL ON KEJETIA</span>
            <h1>Reach more customers with your shop.</h1>
            <p>Sign in to your existing account or follow the guided four-stage process to register as a seller.</p>
            <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>One account for shopping and selling</span></div>
            <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>One stage at a time, with progress shown</span></div>
            <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>Identity documents stay private for review</span></div>
            <div className="seller-auth-security"><LockKeyhole size={17} /><span>Your account credentials are handled securely.</span></div>
          </section>

          <section className="seller-auth-card">
            <div className="seller-auth-tabs" role="tablist" aria-label="Seller account access">
              <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "is-active" : ""} onClick={() => switchMode("signin")}>Sign in</button>
              <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "is-active" : ""} onClick={() => switchMode("signup")}>Create account</button>
            </div>

            {mode === "signup" ? (
              <>
                <span className="seller-auth-kicker">START SELLING ON KEJETIA</span>
                <h2>Create your seller account</h2>
                <p className="seller-auth-subtitle">Follow five guided stages. Each page collects one group of information before moving to the next. Seller country is fixed to Ghana.</p>
                <div className="seller-auth-stage-list" aria-label="Seller registration stages">
                  <div className="seller-auth-stage"><span className="seller-auth-stage-number">1</span><div><strong>Personal Data</strong><small>Legal first name, surname and date of birth.</small></div></div>
                  <div className="seller-auth-stage"><span className="seller-auth-stage-number">2</span><div><strong>Email &amp; Phone</strong><small>Email address, Ghana mobile number and SMS verification.</small></div></div>
                  <div className="seller-auth-stage"><span className="seller-auth-stage-number">3</span><div><strong>Password</strong><small>Create a strong password that meets Kejetia’s security rules.</small></div></div>
                  <div className="seller-auth-stage"><span className="seller-auth-stage-number">4</span><div><strong>Shop</strong><small>Individual or Company details, shop and dispatch address.</small></div></div>
                  <div className="seller-auth-stage"><span className="seller-auth-stage-number">5</span><div><strong>Ghana Card &amp; Documents</strong><small>Ghana Card front and back, passport photo, company documents where required, and agreements.</small></div></div>
                </div>
                <div className="seller-auth-requirements">
                  <ShieldCheck size={19} />
                  <div><strong>Kejetia seller requirements</strong><p>Applicants must be at least 21. A valid email, Ghana mobile number, GhanaPostGPS address, Ghana Card front and back, and a passport-size photo are required. Company accounts must also provide their business registration document. Applications are reviewed before selling is enabled.</p></div>
                </div>
                <Link className="button button-primary full seller-auth-submit" href="/seller/onboarding">Start seller registration <ArrowRight size={17} /></Link>
                <p className="seller-auth-switch-copy">Already have an account? <button type="button" onClick={() => switchMode("signin")}>Sign in</button></p>
              </>
            ) : (
              <>
                <span className="seller-auth-kicker">WELCOME BACK</span>
                <h2>Sign in to continue</h2>
                <p className="seller-auth-subtitle">Use the email address or mobile number and password for your Kejetia account.</p>
                <form className="seller-auth-form" onSubmit={submit}>
                  <label>Email or phone number
                    <span className="seller-auth-input-icon"><Mail size={17} /><input value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" required placeholder="Email address or mobile number" /></span>
                  </label>
                  <label>Password
                    <span className="seller-auth-password">
                      <LockKeyhole size={17} />
                      <input type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" minLength={8} maxLength={128} required placeholder="Enter your password" />
                      <button type="button" className="seller-auth-show-password" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                    </span>
                  </label>
                  <div className="seller-auth-form-options"><Link href="/forgot-password">Forgot password?</Link></div>
                  <button className="button button-primary full seller-auth-submit" disabled={busy}>{busy ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}</button>
                  {message && <p className={messageType === "error" ? "form-message" : "seller-auth-message"} role={messageType === "error" ? "alert" : "status"}>{message}</p>}
                </form>
                <div className="seller-auth-next-step"><ShieldCheck size={17} /><p>Already signed in to Kejetia with Google on this device? Return here without signing out and we’ll recognize your existing session.</p></div>
                <p className="seller-auth-switch-copy">New to Kejetia? <button type="button" onClick={() => switchMode("signup")}>Create an account</button></p>
              </>
            )}
          </section>
        </div>
        <div className="seller-auth-footer">
          <Link href="/">Back to shopping</Link>
          <span>·</span>
          <Link href="/seller-guide">Seller guide</Link>
          <span>·</span>
          <Link href="/seller-policies">Seller policies</Link>
        </div>
      </div>
    </main>
  );
}
