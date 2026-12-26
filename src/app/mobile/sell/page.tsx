import type { Metadata } from "next";
import Link from "next/link";
import { PackagePlus, Store } from "lucide-react";
export const metadata: Metadata = { title: "Sell on mobile", description: "Post a listing with your existing Kejetia account." };
export default function MobileSellPage() {
  return <main className="kj-mobile-page"><header><small>ONE KEJETIA ACCOUNT</small><h1>Sell on Kejetia</h1><p>Post a personal listing or add an optional shop profile without creating another account.</p></header><section className="kj-mobile-entry"><Store size={24}/><h2>Start selling</h2><p>Post an ad with your personal display name, Ghana contact number and listing location. Listings are reviewed before publication.</p><Link className="kj-mobile-primary" href="/sell">Post an ad</Link></section><section className="kj-mobile-entry"><PackagePlus size={24}/><h2>Already have a shop?</h2><p>Approved shops can continue managing their existing listings and subscription.</p><Link className="kj-mobile-primary" href="/seller">Open Vendor Centre</Link></section></main>;
}
