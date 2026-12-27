import Link from "next/link";
import { ArrowLeft, Store } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";


export const metadata: Metadata = {
  title: "Vendor Guide",
  description: "Learn how to prepare accurate product listings and use Kejetia Online Mall as a vendor.",
  alternates: { canonical: new URL("/seller-guide", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Vendor Guide",
    description: "Learn how to prepare accurate product listings and use Kejetia Online Mall as a vendor.",
    url: new URL("/seller-guide", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vendor Guide",
    description: "Learn how to prepare accurate product listings and use Kejetia Online Mall as a vendor.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};


export default function SellerGuidePage() {
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/"><ArrowLeft size={16}/> Back to shopping</Link>
    <header className="legal-header"><span className="section-kicker"><Store size={15}/> VENDOR CENTRE</span><h1>Vendor Guide</h1><p>A practical start-to-finish guide for offering products on Kejetia Online Mall.</p></header>
    <article className="legal-document">
      <section><h2>1. Start with your existing Kejetia account</h2><p>Choose <Link href="/sell">Post an ad</Link> and sign in to your existing account. A shop profile is optional: personal listings use your display name and the contact number and location entered for that listing. To post, you must be at least 21 years old and provide accurate listing details from any of Ghana’s 16 regions. GPS location capture is optional. Use a valid Ghana mobile number and keep your account credentials private. Listings are reviewed before publication. A Ghana Card, payout account and separate vendor login are not required to post a personal listing.</p></section>
      <section><h2>2. Prepare your storefront</h2><p>If you choose to set up a shop, use a clear shop name, accurate contact and location details, and a professional description. Add only information you are authorised to publish. Payout setup is not required for personal listings.</p></section>
      <section><h2>3. Create quality product listings</h2><ol><li>Choose the closest matching category.</li><li>Write a clear title and factual description.</li><li>Upload clear, genuine photos that represent the actual item.</li><li>Enter condition, specifications, available stock and any relevant size or variation.</li><li>Set the correct price and currency and disclose any applicable delivery charges or restrictions.</li><li>Review the listing on mobile and desktop before publishing.</li></ol></section>
      <section><h2>4. Handle buyer enquiries and sales</h2><p>Respond to buyer calls or messages and confirm availability, condition, final price, payment method and delivery or collection directly with the buyer. Arrange payment and delivery between yourselves, keep your own accurate records and fulfil the agreement you make. Legacy historical platform-recorded order records may remain available for reference; new open-marketplace deals are agreed directly and do not use cart or checkout.</p></section>
      <section><h2>5. Communicate safely</h2><p>Reply politely and promptly, explain delays early and confirm important terms in writing. Never request a buyer&apos;s password, mobile-money PIN, card security code or one-time verification code. Use safe payment practices and do not claim payment is confirmed until you can verify receipt through your own account or payment provider.</p></section>
      <section><h2>6. Returns and customer service</h2><p>State cancellation, return, warranty and remedy terms before a direct sale and handle buyer complaints directly and fairly, in line with applicable law. Buyers pay you directly; Kejetia does not collect the purchase price or operate a platform refund process for these sales. The <Link href="/legal/returns">Direct-sale remedies guidance</Link> explains the responsibilities of buyers, vendors and the Platform. Review the <Link href="/seller-policies">Vendor Policies</Link> before listing products.</p></section>
      <section><h2>7. Understand subscriptions and direct payments</h2><p>Personal listings can be submitted with one Kejetia account without a shop profile or vendor subscription. Approved shop features retain the currently implemented vendor subscription rates: GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 monthly offer for the first three paid months, a 30-day trial and seven-day advance renewal reminders. There is no grace period after expiry. Existing approved shops keep their current subscriptions. No per-sale platform commission applies to new direct deals. Buyers pay you directly, so Kejetia does not hold those proceeds or issue a platform payout for them. Historical order and financial records remain unchanged. Keep your own sales, payment, expense and tax records.</p></section>
      <section><h2>8. Promote your products</h2><p>Use the platform&apos;s advertising tools only after reviewing placement, media format, campaign dates, duration, price and cancellation terms. Sponsored content must be accurate and must not mislead customers.</p></section>
      <section><h2>9. Keep your shop in good standing</h2><p>Keep listings and stock accurate, fulfil orders, protect customer data, use lawful product images, and avoid prohibited goods, counterfeit products, fake reviews or deceptive practices. Repeated or serious violations may lead to listing removal or selling restrictions.</p></section>
      <section><h2>10. Need help?</h2><p>Visit the <Link href="/help">Help Centre</Link> or email <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. Include the listing or order reference and never include passwords or verification codes.</p></section>
    </article><footer className="legal-footer"><Link className="button button-primary" href="/seller/onboarding">Open a vendor shop</Link><Link href="/seller-policies">Read Vendor Policies</Link></footer>
  </div></main>;
}
