"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import "../../seller-registration-responsive.css";
import { ArrowLeft, CheckCircle2, Store, UserRound } from "lucide-react";
import { formatGhanaMobileInput } from "@/lib/ghana-mobile";

const GHANA_REGIONS = [
  "Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern",
  "Greater Accra", "North East", "Northern", "Oti", "Savannah",
  "Upper East", "Upper West", "Volta", "Western", "Western North",
];

type SellingMode = "personal" | "shop";

export default function SellerOnboardingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<SellingMode>("personal");
  const [shopName, setShopName] = useState("");
  const [description, setDescription] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopWhatsapp, setShopWhatsapp] = useState("");
  const [whatsappSameAsPhone, setWhatsappSameAsPhone] = useState(false);
  const [region, setRegion] = useState("");
  const [town, setTown] = useState("");
  const [sellerStatus, setSellerStatus] = useState("not_applied");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "shop") setMode("shop");
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/seller/onboard", { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) throw new Error(data.error || "Unable to load your account.");
        const status = String(data.status || "not_applied");
        setSellerStatus(status);
        setShopName(typeof data.storeName === "string" ? data.storeName : "");
        setDescription(typeof data.description === "string" ? data.description : "");
        setShopPhone(typeof data.shopPhone === "string" ? data.shopPhone : "");
        setShopWhatsapp(typeof data.shopWhatsapp === "string" ? data.shopWhatsapp : "");
        setWhatsappSameAsPhone(data.whatsappSameAsPhone === true);
        setRegion(typeof data.shopRegion === "string" ? data.shopRegion : "");
        setTown(typeof data.shopTown === "string" ? data.shopTown : "");
        if (status === "approved" && data.publishStoreName === true && typeof data.storeName === "string" && data.storeName.trim()) {
          router.replace("/seller");
          return;
        }
      } catch (error) {
        if (active) {
          setIsError(true);
          setMessage(error instanceof Error ? error.message : "Unable to load your account.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "shop" && shopName.trim().length < 2) {
      setIsError(true);
      setMessage("Enter a shop name, or choose Post without a shop.");
      return;
    }
    setBusy(true);
    setIsError(false);
    setMessage("");
    try {
      const response = await fetch("/api/seller/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          shopName,
          description,
          shopPhone,
          shopWhatsapp: whatsappSameAsPhone ? "" : shopWhatsapp,
          whatsappSameAsPhone,
          region,
          town,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to save your selling setup.");
      setSellerStatus("approved");
      setMessage(data.message || "Selling is enabled on your existing account.");
      router.replace("/seller");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Unable to save your selling setup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page account-auth-wallpaper kj-auth-screen">
      <div className="app-shell" style={{ maxWidth: 820 }}>
        <Link href="/seller" className="back-link"><ArrowLeft size={16} /> Vendor Centre</Link>
        <header className="page-title">
          <div>
            <span className="section-kicker">START SELLING</span>
            <h1>Sell with your Kejetia account</h1>
            <p>Use the same account for shopping, messages, wishlist, ads and selling. A shop is optional—you can post personal items without creating a separate vendor login.</p>
          </div>
        </header>

        {loading ? <p role="status">Loading your account…</p> : (
          <form className="form-stack" onSubmit={submit}>
            <fieldset className="form-stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="section-heading">Choose how you want to start</legend>
              <button type="button" className={mode === "personal" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"} aria-pressed={mode === "personal"} onClick={() => setMode("personal")}>
                <UserRound size={22} />
                <span><strong>Post without a shop</strong><small>Quick path for personal items and one-off sales. Use your account name and personal contact details.</small></span>
                {mode === "personal" ? <CheckCircle2 size={18} /> : null}
              </button>
              <button type="button" className={mode === "shop" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"} aria-pressed={mode === "shop"} onClick={() => setMode("shop")}>
                <Store size={22} />
                <span><strong>Set up a shop (optional)</strong><small>For regular traders who want a public shop name, description, contact details and location.</small></span>
                {mode === "shop" ? <CheckCircle2 size={18} /> : null}
              </button>
            </fieldset>

            {mode === "shop" ? (
              <section className="form-stack" aria-label="Customer contact options">
                <h2 className="section-heading">Shop details</h2>
                <label className="field-label">Shop name
                  <input value={shopName} onChange={(event) => setShopName(event.target.value)} maxLength={80} autoComplete="organization" required />
                </label>
                <label className="field-label">Shop description (optional)
                  <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} />
                </label>
                <label className="field-label">Shop phone for calls (optional)
                  <input type="tel" inputMode="tel" autoComplete="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} placeholder="+233XXXXXXXXX" value={shopPhone} onChange={(event) => setShopPhone(formatGhanaMobileInput(event.target.value))} />
                </label>
                <label className="field-label">Shop WhatsApp number (optional)
                  <input type="tel" inputMode="tel" autoComplete="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} placeholder="+233XXXXXXXXX" value={whatsappSameAsPhone ? shopPhone : shopWhatsapp} disabled={whatsappSameAsPhone} onChange={(event) => setShopWhatsapp(formatGhanaMobileInput(event.target.value))} />
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={whatsappSameAsPhone} onChange={(event) => setWhatsappSameAsPhone(event.target.checked)} />
                  <span>Use one phone number for both calls and WhatsApp</span>
                </label>
                <div className="form-grid">
                  <label className="field-label">Region (optional)
                    <select value={region} onChange={(event) => setRegion(event.target.value)}>
                      <option value="">Choose a region</option>
                      {GHANA_REGIONS.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <label className="field-label">Town or city (optional)
                    <input value={town} onChange={(event) => setTown(event.target.value)} maxLength={80} autoComplete="address-level2" />
                  </label>
                </div>
              </section>
            ) : null}

            <p className="muted">No bank or MoMo payout details, Ghana Card, identity documents or training are required here. Every listing is still reviewed before it becomes public. If you leave WhatsApp blank, buyers can call you but will not see a WhatsApp button.</p>
            {message ? <p className={isError ? "form-message" : "form-message is-success"} role="status" aria-live="polite">{message}</p> : null}
            <button className="button button-primary" type="submit" disabled={busy || sellerStatus === "suspended"}>
              {busy ? "Saving…" : mode === "shop" ? "Save shop and continue" : "Post without a shop"}
            </button>
            <Link href="/seller" className="button button-secondary">Back to Vendor Centre</Link>
          </form>
        )}
      </div>
    </main>
  );
}
