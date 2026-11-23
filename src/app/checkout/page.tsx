import Link from "next/link";
import { ArrowLeft, MessageCircle, ShieldCheck } from "lucide-react";

export default function CheckoutPage() {
  return (
    <main className="app-page">
      <div className="app-shell">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to marketplace</Link>
        <section className="secure-panel" aria-labelledby="checkout-retired-title">
          <ShieldCheck size={40} />
          <span className="section-kicker">OPEN MARKETPLACE</span>
          <h1 id="checkout-retired-title">Arrange your purchase directly with the seller.</h1>
          <p>Kejetia Market now connects buyers and sellers. The platform no longer creates buyer orders or collects payment for marketplace purchases. Open the product listing to view the seller’s available contact details and agree on payment and delivery directly.</p>
          <Link className="button button-primary" href="/">Browse products <MessageCircle size={16} /></Link>
          <p className="checkout-note">Already have a historical order or an earlier payment that needs attention? Visit order history or contact Kejetia Market support for help with that existing transaction.</p>
          <Link className="button button-soft" href="/orders">View historical orders</Link>
        </section>
      </div>
    </main>
  );
}
