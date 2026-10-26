import Link from "next/link";
import { ArrowLeft, ShoppingBag, Store, UserRound } from "lucide-react";

export default function HelpPage() {
  return <main className="settings-page">
    <Link href="/settings" className="back-link"><ArrowLeft size={16}/> Back to settings</Link>
    <header className="settings-heading"><span className="section-kicker">KEJETIA MARKET SUPPORT</span><h1>Help centre</h1><p>Quick links for common marketplace tasks.</p></header>
    <div className="settings-grid">
      <section className="settings-card"><h2><UserRound size={18}/> Account & profile</h2><p>Sign in to update your profile photo, review account details, and manage preferences.</p><Link className="button button-primary" href="/account">Open account</Link></section>
      <section className="settings-card"><h2><ShoppingBag size={18}/> Orders & delivery</h2><p>Review purchases and check available order or delivery information.</p><Link className="button button-primary" href="/orders">View orders</Link></section>
      <section className="settings-card"><h2><Store size={18}/> Selling on Kejetia</h2><p>Review seller onboarding and shop details from the seller centre.</p><Link className="button button-primary" href="/seller">Seller centre</Link></section>
    </div>
    <section className="settings-card" style={{marginTop:16}}><h2>Stay safe</h2><p>Never share your password or one-time verification code. Confirm order and payment status through your account, and be cautious of requests to pay outside the platform.</p><div className="settings-footer"><Link className="button button-soft" href="/privacy">Privacy information</Link><Link className="button button-soft" href="/settings">Settings</Link></div></section>
  </main>;
}
