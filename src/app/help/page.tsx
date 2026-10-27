import Link from "next/link";
import { ArrowLeft, ShoppingBag, Store, UserRound, ShieldCheck, MessageCircle } from "lucide-react";

export default function HelpPage() {
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Back to Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker">KEJETIA MARKET ONLINE SHOPPING MALL · CUSTOMER CARE</span><h1>Help centre</h1><p>Find order help, seller guidance, returns information, and secure support without opening account management.</p></header>
    <div className="settings-grid">
      <section className="settings-card"><h2><MessageCircle size={18}/> Returns & refunds</h2><p>Read how to report damaged, incorrect, or undelivered items and understand refund steps.</p><Link className="button button-primary" href="/returns">Returns policy</Link></section>
      <section className="settings-card"><h2><ShoppingBag size={18}/> Orders & delivery</h2><p>Review purchases and check available order or delivery information.</p><Link className="button button-primary" href="/orders">View orders</Link></section>
      <section className="settings-card"><h2><Store size={18}/> Selling on Kejetia</h2><p>Review seller onboarding and shop details from the seller centre.</p><Link className="button button-primary" href="/seller">Seller centre</Link></section>
    </div>
    <section className="settings-card" style={{marginTop:16}}><h2><ShieldCheck size={18}/> Stay safe</h2><p>Never share your password or one-time verification code. Confirm order and payment status through your account, and be cautious of requests to pay outside the platform.</p><div className="settings-footer"><Link className="button button-soft" href="/privacy">Privacy notice</Link><Link className="button button-soft" href="/terms">Terms and conditions</Link><Link className="button button-soft" href="mailto:support@kejetiaonlinemall.com">Email support</Link></div></section>
  </main>;
}
