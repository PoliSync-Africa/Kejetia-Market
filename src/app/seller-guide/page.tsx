import Link from "next/link";
import { ArrowLeft, ClipboardCheck, PackagePlus, Store } from "lucide-react";

export default function SellerGuidePage() {
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker">SELL WITH US</span><h1>Seller guide</h1><p>A practical guide to setting up a shop and managing orders on Kejetia Market Online Shopping Mall.</p></header>
    <div className="settings-grid">
      <section className="settings-card"><h2><Store size={18}/> 1. Open your shop</h2><p>Sign in, open the seller centre, choose your business type, and provide accurate contact, location, and verification details requested by the platform.</p><Link className="button button-primary" href="/seller">Open seller centre</Link></section>
      <section className="settings-card"><h2><PackagePlus size={18}/> 2. Create listings</h2><p>Use accurate product names, descriptions, prices, stock counts, condition details, and clear images you have permission to use. Keep inventory current.</p><Link className="button button-soft" href="/seller">Manage products</Link></section>
      <section className="settings-card"><h2><ClipboardCheck size={18}/> 3. Fulfil orders</h2><p>Check confirmed payment status, package products securely, dispatch within the promised timeframe, and enter truthful tracking and delivery details. Do not mark an order delivered before it arrives.</p><Link className="button button-soft" href="/seller">Seller dashboard</Link></section>
    </div>
    <section className="settings-card" style={{marginTop:16}}><h2>Seller responsibilities</h2><ul><li>Sell only lawful products you are authorised to offer.</li><li>Disclose pricing, condition, availability, delivery charges and material restrictions.</li><li>Respond promptly and respectfully to buyer questions and disputes.</li><li>Do not fabricate reviews, create fake orders, or request off-platform payment to bypass controls.</li><li>Review the seller agreement and policies before listing products.</li></ul><div className="settings-footer"><Link href="/legal#seller-agreement" className="button button-primary">Seller agreement</Link><Link href="/seller-policies" className="button button-soft">Seller policies</Link></div></section>
  </main>;
}
