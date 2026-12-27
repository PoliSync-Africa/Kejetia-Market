import Link from "next/link";
import { ArrowLeft, MessageCircle, ShieldCheck, Wallet, Megaphone } from "lucide-react";

export default function SellerPayoutsPage() {
  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/seller" className="back-link"><ArrowLeft size={16} /> Vendor Centre</Link>

        <div className="page-title">
          <div>
            <span className="section-kicker">VENDOR CENTRE / DIRECT SALES</span>
            <h1>Customer payments</h1>
            <p>Connect with customers and arrange payment directly. Kejetia does not collect or distribute payment for direct marketplace sales.</p>
            <p className="form-message" role="note">This page applies only to past recorded orders. Kejetia does not hold buyer money for new direct-deal sales agreed through Call, WhatsApp, or Messages; buyers pay vendors directly and these deals do not create a Kejetia payout.</p>
          </div>
          <span className="account-role"><Wallet size={15} /> Open marketplace</span>
        </div>

        <section className="dashboard-card" aria-labelledby="direct-payments-title">
          <div className="card-heading">
            <MessageCircle aria-hidden="true" />
            <div>
              <h2 id="direct-payments-title">Customers pay you directly</h2>
              <p>Agree on the payment method and delivery or collection arrangements with each customer.</p>
            </div>
          </div>

          <div className="metric-grid" style={{ marginTop: 20 }}>
            <article className="loading-card">
              <MessageCircle aria-hidden="true" />
              <h3>1. Talk to the customer</h3>
              <p>Use the marketplace contact options to discuss the item, final price, delivery, and payment method.</p>
            </article>
            <article className="loading-card">
              <ShieldCheck aria-hidden="true" />
              <h3>2. Confirm payment yourself</h3>
              <p>Check your own bank or mobile-money account before handing over goods. Do not rely on screenshots alone.</p>
            </article>
            <article className="loading-card">
              <Wallet aria-hidden="true" />
              <h3>3. Keep your sales proceeds</h3>
              <p>Customer sales proceeds go directly between you and the customer. Kejetia does not hold a vendor balance or schedule a payout for these sales.</p>
            </article>
          </div>
        </section>

        <section className="dashboard-card" aria-labelledby="platform-payments-title">
          <div className="card-heading">
            <Megaphone aria-hidden="true" />
            <div>
              <h2 id="platform-payments-title">Payments to Kejetia are separate</h2>
              <p>Paystack is used for Kejetia platform charges, such as vendor subscriptions and paid promotions. These are not payments for your direct customer sales.</p>
            </div>
          </div>
          <div className="form-actions" style={{ marginTop: 18, display: "flex", flexWrap: "wrap", gap: 12 }}>
            <Link href="/seller" className="button button-primary">Return to Vendor Centre</Link>
            <Link href="/seller#seller-section-promote" className="button button-soft">Manage promotions</Link>
          </div>
        </section>

        <p className="form-message" role="note">
          Legacy order-based balance and payout figures are not shown here because they do not represent the open marketplace&apos; direct-payment model.
        </p>
      </div>
    </main>
  );
}
