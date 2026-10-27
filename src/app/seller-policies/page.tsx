import Link from "next/link";
import { ArrowLeft, Ban, BadgeCheck, Truck } from "lucide-react";

export default function SellerPoliciesPage() {
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker">SELL WITH US · POLICIES</span><h1>Seller policies</h1><p>Baseline listing, fulfilment, customer service, and marketplace conduct requirements.</p></header>
    <div className="settings-grid">
      <section className="settings-card"><h2><BadgeCheck size={18}/> Listings and authenticity</h2><p>Listings must be accurate, legal, and not misleading. Sellers must be authorised to sell their products and must not list counterfeit, stolen, prohibited, unsafe, or misrepresented goods.</p></section>
      <section className="settings-card"><h2><Truck size={18}/> Orders and delivery</h2><p>Maintain accurate stock, honour accepted orders, package safely, dispatch on time, and update tracking with truthful sender, vehicle, time, and delivery details where requested.</p></section>
      <section className="settings-card"><h2><Ban size={18}/> Prohibited conduct</h2><p>Fake orders, fabricated reviews, deceptive discounts, harassment, misuse of customer data, unauthorised account access, and attempts to evade payment or platform controls are prohibited.</p></section>
    </div>
    <section className="settings-card" style={{marginTop:16}}><h2>Fees, complaints and enforcement</h2><p>Applicable marketplace, advertising, payment, and withdrawal fees should be disclosed before sellers commit to them. Serious complaints may lead to a listing review, temporary restrictions, or account suspension, with an appeal route where appropriate and legally permitted.</p><p>For assistance, email <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>.</p><div className="settings-footer"><Link href="/legal#seller-agreement" className="button button-primary">Read seller agreement</Link><Link href="/seller-guide" className="button button-soft">Seller guide</Link></div></section>
  </main>;
}
