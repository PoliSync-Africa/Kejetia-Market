import type { Metadata } from "next";
import Link from "next/link";
import { PackagePlus, Store } from "lucide-react";
export const metadata: Metadata = { title: "Sell on mobile", description: "Continue to Kejetia's existing vendor registration and listing workspace." };
export default function MobileSellPage() {
  return <main className="kj-mobile-page"><header><small>YOUR VENDOR WORKSPACE</small><h1>Sell on Kejetia</h1><p>Use your existing account, registration and listing tools.</p></header><section className="kj-mobile-entry"><Store size={24}/><h2>New to selling?</h2><p>Complete the existing vendor registration and verification steps.</p><Link className="kj-mobile-primary" href="/seller/onboarding">Start vendor registration</Link></section><section className="kj-mobile-entry"><PackagePlus size={24}/><h2>Already a vendor?</h2><p>Manage your listings in the existing seller workspace.</p><Link className="kj-mobile-primary" href="/seller">Open seller workspace</Link></section></main>;
}
