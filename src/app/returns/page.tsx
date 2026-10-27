import Link from "next/link";
import { ArrowLeft, PackageCheck, RefreshCcw, ShieldCheck } from "lucide-react";

export default function ReturnsPage() {
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker">CUSTOMER CARE · RETURNS</span><h1>Returns and refunds</h1><p>Guidance for return requests, order problems, cancellations, and refunds.</p></header>
    <div className="settings-grid">
      <section className="settings-card"><h2><PackageCheck size={18}/> Report an order problem</h2><p>If an item is missing, damaged, incorrect, or not delivered, keep your order reference and provide a clear description and supporting evidence where appropriate.</p><Link className="button button-primary" href="/orders">View my orders</Link></section>
      <section className="settings-card"><h2><RefreshCcw size={18}/> Refund process</h2><p>Requests are reviewed against order status, seller information, payment-provider status, the disclosed seller policy, and applicable law. If a refund is approved, it should be sent through the original payment channel where practicable.</p><a className="button button-soft" href="mailto:support@kejetiaonlinemall.com?subject=Returns%20and%20refunds">Contact support</a></section>
      <section className="settings-card"><h2><ShieldCheck size={18}/> Your rights</h2><p>Seller return conditions must be disclosed before purchase and cannot remove consumer rights that are mandatory under applicable law. Change-of-mind requests may depend on the product and disclosed return conditions.</p><Link className="button button-soft" href="/terms">Read terms and conditions</Link></section>
    </div>
    <section className="settings-card" style={{marginTop:16}}><h2>What to include in a request</h2><ul><li>Order number and the item concerned.</li><li>A brief explanation of the issue and when it was noticed.</li><li>Photos or delivery evidence when relevant and safe to provide.</li><li>Your preferred contact method for follow-up.</li></ul><p>Never send your password, one-time code, or full payment credentials to a seller or support email.</p><p><strong>Support:</strong> <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a></p></section>
  </main>;
}
