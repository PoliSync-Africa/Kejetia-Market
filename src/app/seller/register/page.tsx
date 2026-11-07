"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole,
  Mail, ShieldCheck, ShoppingBag, Store, UserRound,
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
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [legalConsent, setLegalConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success" | "info">("info");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setMode(params.get("mode") === "signup" ? "signup" : "signin");
    const continueAsSeller = params.get("continue") === "seller";
    if (continueAsSeller) {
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
      if (mode === "signup") {
        if (password !== confirmPassword) {
          setMessage("Your passwords do not match.");
          setMessageType("error");
          return;
        }
        if (!legalConsent) {
          setMessage("Please accept the Terms and Conditions and Privacy Policy to create your account.");
          setMessageType("error");
          return;
        }
        // First create the basic Kejetia login. The vendor profile, shop address,
        // identity documents and verification questions are collected later in
        // the dedicated seller-onboarding step, not on this auth screen.
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({
            accountType: "buyer",
            firstName: firstName.trim(),
            surname: surname.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim(),
            password,
            dateOfBirth,
            legalConsent: true,
            legalVersion: "2026-10-27",
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setMessage(data.error || "We could not create your account. Check your details and try again.");
          setMessageType("error");
          return;
        }
        if (data.requiresEmailVerification === true) {
          window.location.assign(
            "/verify-email?email=" + encodeURIComponent(data.email || email) +
            "&returnTo=" + encodeURIComponent(SELLER_RETURN),
          );
          return;
        }
        if (data.user) {
          setUser(data.user as AccountUser);
          continueToSellerSetup(data.user as AccountUser);
          return;
        }
        setIdentifier(email);
        setMode("signin");
        setMessage(data.message || "Your account was created. Sign in to continue setting up your shop.");
        setMessageType("success");
        return;
      }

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
        setMessage("We couldn't confirm your account. Please try again.");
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
              <h2>{sellerAlreadyStarted ? "Welcome back" : "You're already signed in"}</h2>
              <p className="muted">Continue as <strong>{user.firstName} {user.surname || ""}</strong>{user.email ? <> ({user.email})</> : ""}.</p>
              {sellerAlreadyStarted && <p className="seller-auth-status"><ShieldCheck size={17} /> Seller status: {status}</p>}
              <button className="button button-primary full" type="button" disabled={busy} onClick={() => continueToSellerSetup(user)}>
                {sellerAlreadyStarted ? "Open Seller Centre" : "Continue to seller setup"} <ArrowRight size={17} />
              </button>
              <button className="button button-soft full" type="button" disabled={busy} onClick={useDifferentAccount}>Use a different account</button>
              <p className="seller-auth-small">Your existing sign-in—including a Google-authenticated buyer session—will be reused. We won't create a duplicate account.</p>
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
            <p>Sign in or create your Kejetia account first. Once you're in, we'll guide you through setting up your shop.</p>
            <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>One account for your Kejetia experience</span></div>
            <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>A guided seller setup after sign-in</span></div>
            <div className="seller-auth-benefit"><CheckCircle2 size={18} /><span>Track the status of your seller application</span></div>
            <div className="seller-auth-security"><LockKeyhole size={17} /><span>Your account credentials are handled securely.</span></div>
          </section>

          <section className="seller-auth-card">
            <div className="seller-auth-tabs" role="tablist" aria-label="Account access">
              <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "is-active" : ""} onClick={() => switchMode("signin")}>Sign in</button>
              <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "is-active" : ""} onClick={() => switchMode("signup")}>Create account</button>
            </div>

            <span className="seller-auth-kicker">{mode === "signin" ? "WELCOME BACK" : "JOIN KEJETIA MARKET"}</span>
            <h2>{mode === "signin" ? "Sign in to continue" : "Create your account"}</h2>
            <p className="seller-auth-subtitle">
              {mode === "signin"
                ? "Enter the email or phone number and password for your Kejetia account."
                : "Create your login here. Shop details and seller verification come in the next step."}
            </p>

            <form className="seller-auth-form" onSubmit={submit}>
              {mode === "signup" && (
                <>
                  <div className="seller-auth-name-grid">
                    <label>First name
                      <input value={firstName} onChange={event => setFirstName(event.target.value)} autoComplete="given-name" maxLength={60} required />
                    </label>
                    <label>Surname
                      <input value={surname} onChange={event => setSurname(event.target.value)} autoComplete="family-name" maxLength={60} required />
                    </label>
                  </div>
                  <label>Email address
                    <span className="seller-auth-input-icon"><Mail size={17} /><input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" maxLength={254} required placeholder="you@example.com" /></span>
                  </label>
                  <label>Mobile number
                    <input type="tel" value={phone} onChange={event => setPhone(event.target.value)} autoComplete="tel" maxLength={30} required placeholder="024 123 4567" />
                  </label>
                  <label>Date of birth
                    <input type="date" value={dateOfBirth} onChange={event => setDateOfBirth(event.target.value)} max={new Date(Date.UTC(new Date().getUTCFullYear() - 18, new Date().getUTCMonth(), new Date().getUTCDate())).toISOString().slice(0, 10)} required />
                    <small>You'll need to be 18 or older to create an account.</small>
                  </label>
                </>
              )}

              {mode === "signin" && <label>Email or phone number
                <input value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" required placeholder="Email address or mobile number" />
              </label>}

              <label>Password
                <span className="seller-auth-password">
                  <LockKeyhole size={17} />
                  <input type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} maxLength={128} required placeholder={mode === "signin" ? "Enter your password" : "At least 8 characters"} />
                  <button type="button" className="seller-auth-show-password" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                </span>
              </label>

              {mode === "signup" ? (
                <>
                  <label>Confirm password
                    <input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required placeholder="Re-enter your password" />
                  </label>
                  <label className="seller-auth-consent">
                    <input type="checkbox" checked={legalConsent} onChange={event => setLegalConsent(event.target.checked)} required />
                    <span>I agree to the <Link href="/legal#terms" target="_blank">Terms and Conditions</Link> and <Link href="/legal#privacy" target="_blank">Privacy Policy</Link>.</span>
                  </label>
                </>
              ) : (
                <div className="seller-auth-form-options"><Link href="/forgot-password">Forgot password?</Link></div>
              )}

              <button className="button button-primary full seller-auth-submit" disabled={busy || (mode === "signup" && !legalConsent)}>
                {busy ? "Please wait…" : mode === "signin" ? <>Sign in <ArrowRight size={17} /></> : <>Create account <ArrowRight size={17} /></>}
              </button>
              {message && <p className={messageType === "error" ? "form-message" : "seller-auth-message"} role={messageType === "error" ? "alert" : "status"}>{message}</p>}
            </form>

            <div className="seller-auth-next-step">
              <ShieldCheck size={17} />
              <p>{mode === "signup"
                ? "After your account is verified, sign in and continue to the separate seller setup."
                : "Already signed in to Kejetia with Google on this device? Return here without signing out and we'll recognize your existing session."}</p>
            </div>
            {mode === "signin" ? (
              <p className="seller-auth-switch-copy">New to Kejetia? <button type="button" onClick={() => switchMode("signup")}>Create an account</button></p>
            ) : (
              <p className="seller-auth-switch-copy">Already have an account? <button type="button" onClick={() => switchMode("signin")}>Sign in</button></p>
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
