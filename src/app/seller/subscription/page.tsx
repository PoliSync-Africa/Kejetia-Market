import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import VendorSubscriptionPanel from "@/components/VendorSubscriptionPanel";

export const dynamic = "force-dynamic";

export default function SellerSubscriptionPage() {
  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/seller" className="back-link"><ArrowLeft size={16} /> Vendor Centre</Link>
        <header className="page-title">
          <div>
            <span className="section-kicker">VENDOR CENTRE / SUBSCRIPTION</span>
            <h1>Shop subscription</h1>
            <p>Review your current subscription, trial dates, renewal options and Paystack payment status. Your subscription is separate from direct deals: buyers pay you directly, and Kejetia never holds buyer funds.</p>
          </div>
          <ShieldCheck size={24} aria-hidden="true" />
        </header>
        <VendorSubscriptionPanel />
      </div>
    </main>
  );
}
