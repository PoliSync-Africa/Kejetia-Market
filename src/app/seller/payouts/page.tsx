"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Wallet } from "lucide-react";

type PayoutAccount = {
  method: "mobile_money" | "bank";
  provider: string;
  bankName?: string;
  bankCode?: string;
  accountHolderName?: string;
  accountNumberMasked: string;
  status: string;
  updatedAt?: string;
};

type StatementRow = { orderReference: string; itemId: string; productName: string; quantity: number; gross: number; commission: number; sellerNet: number; deliveryStatus: string; statementStatus: string; };
type StatementData = { items: StatementRow[]; note: string; pagination: { page: number; totalPages: number; hasPreviousPage: boolean; hasNextPage: boolean; }; };

type PayoutData = {
  currency: string;
  balance: { eligibleBalance: number; heldBalance: number; settledAmount: number; note: string };
  payoutAccount: PayoutAccount | null;
  supportedMobileMoneyProviders: string[];
};

type PaystackBankOption = { name: string; code: string };

const money = (value: number) => new Intl.NumberFormat("en-GH", {
  style: "currency",
  currency: "GHS",
  minimumFractionDigits: 2
}).format(Number.isFinite(value) ? value : 0);

export default function SellerPayoutsPage() {
  const [data, setData] = useState<PayoutData | null>(null);
  const [statement, setStatement] = useState<StatementData | null>(null);
  const [statementPage, setStatementPage] = useState(1);
  const [statementMessage, setStatementMessage] = useState("Loading financial statement…");
  const [method, setMethod] = useState<"mobile_money" | "bank">("mobile_money");
  const [provider, setProvider] = useState("MTN Mobile Money");
  const [bankName, setBankName] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [banks, setBanks] = useState<PaystackBankOption[]>([]);
  const [banksMessage, setBanksMessage] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [message, setMessage] = useState("Loading payout details…");
  const [busy, setBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [mobileMoneyChallengeId, setMobileMoneyChallengeId] = useState("");
  const [mobileMoneyCode, setMobileMoneyCode] = useState("");
  const [mobileMoneyBusy, setMobileMoneyBusy] = useState(false);

  async function load() {
    try {
      const response = await fetch("/api/seller/payout-account", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to load payout details.");
      setData(result as PayoutData);
      if (result.payoutAccount) {
        setMethod(result.payoutAccount.method);
        setProvider(result.payoutAccount.provider);
        setBankName(result.payoutAccount.bankName || "");
        setBankCode(result.payoutAccount.bankCode || "");
        setAccountHolderName(result.payoutAccount.accountHolderName || "");
      }
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load payout details.");
    }
  }

  async function loadStatement(page = 1) {
    try {
      const response = await fetch(`/api/seller/finance?page=${page}&pageSize=25`, { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to load financial statement.");
      setStatement(result as StatementData);
      setStatementPage(page);
      setStatementMessage("");
    } catch (error) {
      setStatementMessage(error instanceof Error ? error.message : "Unable to load financial statement.");
    }
  }

  useEffect(() => { void load(); void loadStatement(1); }, []);

  useEffect(() => {
    if (method !== "bank") return;
    let active = true;
    setBanksMessage("");
    fetch("/api/payments/paystack/banks", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(result.banks)) throw new Error(result.error || "Could not load supported banks.");
        if (active) setBanks(result.banks.filter((bank: unknown): bank is PaystackBankOption => Boolean(bank && typeof bank === "object" && typeof (bank as PaystackBankOption).name === "string" && typeof (bank as PaystackBankOption).code === "string")));
      })
      .catch((error: unknown) => { if (active) setBanksMessage(error instanceof Error ? error.message : "Could not load supported banks."); });
    return () => { active = false; };
  }, [method]);

  async function verifyBankAccount() {
    setVerifyBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/seller/payout-account", { method: "POST", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to verify the bank account.");
      setMessage(result.message || "Bank account verified.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to verify the bank account.");
    } finally {
      setVerifyBusy(false);
    }
  }

  async function requestMobileMoneyCode() {
    setMobileMoneyBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/seller/payout-account/mobile-money/request", { method: "POST", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to send the verification code.");
      setMobileMoneyChallengeId(typeof result.challengeId === "string" ? result.challengeId : "");
      setMobileMoneyCode("");
      setMessage(result.message || "Verification code sent.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to send the verification code.");
    } finally {
      setMobileMoneyBusy(false);
    }
  }

  async function verifyMobileMoneyCode() {
    if (!mobileMoneyChallengeId) {
      setMessage("Request a verification code first.");
      return;
    }
    setMobileMoneyBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/seller/payout-account/mobile-money/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ challengeId: mobileMoneyChallengeId, code: mobileMoneyCode })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to verify the mobile-money number.");
      setMobileMoneyChallengeId("");
      setMobileMoneyCode("");
      setMessage(result.message || "Phone control verified. Wallet ownership still requires confirmation.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to verify the mobile-money number.");
    } finally {
      setMobileMoneyBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/seller/payout-account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          provider: method === "bank" ? "Bank transfer" : provider,
          bankName: method === "bank" ? bankName : undefined,
          bankCode: method === "bank" ? bankCode : undefined,
          accountHolderName,
          accountNumber
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to save payout details.");
      setAccountNumber("");
      setMobileMoneyChallengeId("");
      setMobileMoneyCode("");
      setMessage(result.message || "Payout details saved.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save payout details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/seller" className="back-link"><ArrowLeft size={16} /> Seller Centre</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SELLER CENTRE / FINANCE</span>
            <h1>Earnings &amp; payout details</h1>
            <p>View your settlement eligibility and securely register your Ghana bank or mobile-money destination.</p>
          </div>
          <span className="account-role"><Wallet size={15} /> Seller only</span>
        </div>

        {data && (
          <>
            <section className="dashboard-card">
              <div className="card-heading">
                <Wallet />
                <div><h2>Your seller balance</h2><p>Ghana cedis · Calculated from your paid order allocations</p></div>
              </div>
              <div className="form-grid">
                <div className="loading-card"><small>Eligible for settlement review</small><h2>{money(data.balance.eligibleBalance)}</h2></div>
                <div className="loading-card"><small>Held pending delivery / review</small><h2>{money(data.balance.heldBalance)}</h2></div>
                <div className="loading-card"><small>Previously settled</small><h2>{money(data.balance.settledAmount)}</h2></div>
              </div>
              <p className="form-message" role="status">{data.balance.note}</p>
            </section>

            <section className="dashboard-card">
              <h2>Item-level financial statement</h2>
              <p>Verified paid orders only. Amounts are in Ghana cedis (GHS); each product line is shown separately.</p>
              {statement?.items.length ? (
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Order / product</th><th>Gross</th><th>Commission</th><th>Your proceeds</th><th>Delivery</th><th>Settlement status</th></tr></thead>
                    <tbody>{statement.items.map((item) => (
                      <tr key={`${item.orderReference}-${item.itemId}`}>
                        <td><strong>{item.productName}</strong><br /><small>Order {item.orderReference.slice(-8)} · Qty {item.quantity}</small></td>
                        <td>{money(item.gross)}</td><td>{money(item.commission)}</td><td><strong>{money(item.sellerNet)}</strong></td>
                        <td>{item.deliveryStatus.replaceAll("_", " ")}</td>
                        <td>{item.statementStatus.replaceAll("_", " ")}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                  <div className="form-actions">
                    <button type="button" className="button button-soft" disabled={!statement.pagination.hasPreviousPage} onClick={() => void loadStatement(statementPage - 1)}>Previous</button>
                    <span>Page {statement.pagination.page} of {Math.max(1, statement.pagination.totalPages)}</span>
                    <button type="button" className="button button-soft" disabled={!statement.pagination.hasNextPage} onClick={() => void loadStatement(statementPage + 1)}>Next</button>
                  </div>
                </div>
              ) : <p className="muted">{statementMessage || "No paid item allocations are available for this statement yet."}</p>}
              {statement && <p className="form-message" role="status">{statement.note}</p>}
            </section>

            <section className="dashboard-card">
              <h2>Registered payout destination</h2>
              {data.payoutAccount ? (
                <div className="loading-card">
                  <p><b>Method:</b> {data.payoutAccount.method === "mobile_money" ? "Mobile money" : "Bank transfer"}</p>
                  <p><b>Provider:</b> {data.payoutAccount.method === "bank" ? data.payoutAccount.bankName : data.payoutAccount.provider}</p>
                  <p><b>Account holder:</b> {data.payoutAccount.accountHolderName || "Protected details unavailable"}</p>
                  <p><b>Account number:</b> {data.payoutAccount.accountNumberMasked}</p>
                  <p><b>Verification status:</b> {data.payoutAccount.status.replaceAll("_", " ")}</p>
                  {data.payoutAccount.method === "bank" && data.payoutAccount.status !== "verified" && (
                    <div className="form-stack">
                      <p className="muted">Verify that the bank account number belongs to the account holder name above. Paystack checks the bank record; no transfer is made.</p>
                      <button type="button" className="button button-primary" onClick={() => void verifyBankAccount()} disabled={verifyBusy || busy}>
                        {verifyBusy ? "Checking with Paystack…" : "Verify bank account ownership"}
                      </button>
                    </div>
                  )}
                  {data.payoutAccount.method === "mobile_money" && data.payoutAccount.status === "pending_verification" && (
                    <div className="form-stack">
                      <p className="muted">Verify access to this saved mobile number by SMS. This confirms phone control only; it does not prove the wallet&apos;s registered owner. Payouts remain blocked until ownership is separately confirmed.</p>
                      {!mobileMoneyChallengeId ? (
                        <button type="button" className="button button-primary" onClick={() => void requestMobileMoneyCode()} disabled={mobileMoneyBusy || busy}>
                          {mobileMoneyBusy ? "Sending code…" : "Send mobile-money verification code"}
                        </button>
                      ) : (
                        <>
                          <label className="field-label">Six-digit SMS code
                            <input inputMode="numeric" autoComplete="one-time-code" value={mobileMoneyCode} onChange={(event) => setMobileMoneyCode(event.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} pattern="[0-9]{6}" required />
                          </label>
                          <div className="form-actions">
                            <button type="button" className="button button-primary" onClick={() => void verifyMobileMoneyCode()} disabled={mobileMoneyBusy || mobileMoneyCode.length !== 6}>
                              {mobileMoneyBusy ? "Verifying…" : "Verify phone number"}
                            </button>
                            <button type="button" className="button button-soft" onClick={() => void requestMobileMoneyCode()} disabled={mobileMoneyBusy}>Resend code</button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {data.payoutAccount.method === "mobile_money" && data.payoutAccount.status === "phone_control_verified_pending_ownership" && (
                    <p className="muted">Phone control verified by SMS. Wallet ownership is not yet confirmed, so this destination is not eligible for payouts. Complete provider name verification or authorized manual review.</p>
                  )}
                </div>
              ) : <p className="muted">No payout destination has been registered.</p>}

              <form className="form-stack" onSubmit={save}>
                <h3>{data.payoutAccount ? "Update payout destination" : "Register payout destination"}</h3>
                <p>For security, payout details are encrypted and the full account number is never displayed after saving. Enter it again when replacing your destination. New or changed destinations remain pending verification until the relevant checks are completed. This page cannot initiate a transfer.</p>
                <label className="field-label">Payout method
                  <select value={method} onChange={(event) => setMethod(event.target.value as "mobile_money" | "bank")}>
                    <option value="mobile_money">Mobile money</option>
                    <option value="bank">Bank transfer</option>
                  </select>
                </label>
                {method === "mobile_money" ? (
                  <label className="field-label">Mobile-money network
                    <select value={provider} onChange={(event) => setProvider(event.target.value)}>
                      {data.supportedMobileMoneyProviders.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                ) : (
                  <label className="field-label">Bank supported by Paystack
                    <select value={bankCode} onChange={(event) => {
                      const selected = banks.find((item) => item.code === event.target.value);
                      setBankCode(selected?.code || "");
                      setBankName(selected?.name || "");
                    }} required disabled={Boolean(banksMessage) || banks.length === 0}>
                      <option value="">{banksMessage ? "Bank list unavailable" : "Select your bank"}</option>
                      {banks.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                    </select>
                    {banksMessage ? <small className="form-message" role="status">{banksMessage}</small> : <small className="muted">Loaded from Paystack&apos;s current Ghana bank directory.</small>}
                  </label>
                )}
                <label className="field-label">Account holder name
                  <input value={accountHolderName} onChange={(event) => setAccountHolderName(event.target.value)} maxLength={120} autoComplete="name" required />
                </label>
                <label className="field-label">{method === "mobile_money" ? "Mobile-money number" : "Bank account number"}
                  <input value={accountNumber} onChange={(event) => setAccountNumber(method === "mobile_money" ? event.target.value.slice(0, 13) : event.target.value)} pattern={method === "mobile_money" ? "[+]23354[0-9]{7}" : undefined} minLength={method === "mobile_money" ? 13 : undefined} maxLength={method === "mobile_money" ? 13 : 40} placeholder={method === "mobile_money" ? "+233541234567" : "Bank account number"} autoComplete="off" required />
                </label>
                <button className="button button-primary" disabled={busy}>{busy ? "Saving securely…" : "Save payout destination"}</button>
              </form>
            </section>
          </>
        )}

        {message && <div className="form-message" role="status">{message}</div>}
      </div>
    </main>
  );
}
