"use client";

import { FormEvent, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";

export default function ActivateAdvertiserPage() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [firstName,setFirstName] = useState("");
  const [surname,setSurname] = useState("");
  const [password,setPassword] = useState("");
  const [confirm,setConfirm] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!token) { setError("Invitation token is missing. Use the full invitation link sent by Kejetia Market."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/advertiser/activate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,firstName,surname,password})});
      const result = await response.json().catch(()=>({}));
      if (!response.ok) { setError(result.error || "Unable to activate this account."); return; }
      router.replace(result.redirectTo || "/advertise");
    } catch { setError("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }
  return <main className="app-page"><div className="app-shell" style={{maxWidth:560}}><Link href="/" className="back-link">Kejetia Market</Link><section className="dashboard-card"><span className="section-kicker">BUSINESS ADVERTISING</span><h1>Activate your advertiser account</h1><p>Set up secure sign-in for your approved business. The invitation is single-use and expires after 72 hours.</p>{error&&<div className="form-message form-error" role="alert">{error}</div>}<form className="form-stack" onSubmit={submit}><input autoComplete="given-name" placeholder="First name" value={firstName} onChange={e=>setFirstName(e.target.value)} maxLength={60} required disabled={busy}/><input autoComplete="family-name" placeholder="Surname" value={surname} onChange={e=>setSurname(e.target.value)} maxLength={60} required disabled={busy}/><input type="password" autoComplete="new-password" placeholder="Create password (8–128 characters)" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={128} required disabled={busy}/><input type="password" autoComplete="new-password" placeholder="Confirm password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={8} maxLength={128} required disabled={busy}/><button className="button button-primary" disabled={busy}>{busy?"Activating…":"Activate advertiser account"}</button></form><p className="muted-copy">If you already have an account with this email, sign in and contact support to link advertiser access.</p></section></div></main>;
}
