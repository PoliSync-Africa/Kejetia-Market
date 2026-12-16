import Link from "next/link";
import { ArrowLeft, PackageCheck } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";


export const metadata: Metadata = {
  title: "Direct-Sale Returns and Remedies Guidance",
  description: "Understand direct buyer-vendor cancellation, return and remedy responsibilities on Kejetia Online Mall.",
  alternates: { canonical: new URL("/legal/returns", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Direct-Sale Returns and Remedies Guidance",
    description: "Understand direct buyer-vendor cancellation, return and remedy responsibilities on Kejetia Online Mall.",
    url: new URL("/legal/returns", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Direct-Sale Returns and Remedies Guidance",
    description: "Understand direct buyer-vendor cancellation, return and remedy responsibilities on Kejetia Online Mall.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};


export default function ReturnsPage() {
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/"><ArrowLeft size={16}/> Back to shopping</Link>
    <header className="legal-header"><span className="section-kicker"><PackageCheck size={15}/> CUSTOMER CARE</span><h1>Direct-Sale Returns, Cancellations and Remedies Guidance</h1><p><strong>Kejetia Online Mall · Effective 16 December 2026</strong></p><p>This Policy explains how buyers can request returns, refunds, replacements and cancellations. It applies to purchases made through Kejetia Online Mall and should be read with our Terms and Conditions, Vendor Policies and Privacy Notice. Mandatory consumer rights under applicable law remain unaffected.</p></header>
    <article className="legal-document">
      <section><h2>1. Marketplace model and scope</h2><p>Kejetia Online Mall is an open marketplace that helps buyers discover products and contact independent vendors. For ordinary listings, the buyer and vendor negotiate and complete the sale directly. Kejetia does not operate buyer checkout, collect or hold the purchase price, verify direct payments, transfer seller proceeds or issue refunds for those purchases. The vendor is responsible for the agreed sale, accurate descriptions, product condition, fulfilment, warranties and remedies, subject to applicable law.</p><p>This page is guidance, not a platform promise to mediate or reimburse every private sale. Kejetia may receive reports, review available listing/account records, moderate content and take action under platform rules. Nothing here excludes obligations or remedies that applicable law places directly on Kejetia or the parties.</p></section>
      <section><h2>2. Buyer and vendor responsibilities: agree terms before paying</h2><p>Before sending money, buyers should confirm the vendor’s identity and contact details, product availability and condition, exact item and quantity, final price and any delivery charges, payment method, collection/delivery arrangements, delivery timing, cancellation terms, return/warranty terms and applicable restrictions. Keep the listing, written agreement, receipts and communications.</p><p>Vendors must disclose material information and charges before the buyer commits, honour the terms agreed, and not misrepresent product condition, stock, delivery or consumer rights. Do not request or disclose passwords, mobile-money PINs, one-time codes or card security codes.</p></section>
      <section><h2>3. Cancellations, returns and remedies for direct sales</h2><p>Contact the vendor directly as soon as possible to request cancellation, return, repair, replacement, missing-item delivery or refund. The vendor and buyer should follow their agreement and applicable law. A vendor must not use a blanket “no refunds” statement to defeat a mandatory consumer right, warranty or other remedy. Whether a change-of-mind return is available depends on the agreement, product and applicable law.</p><p>Kejetia does not impose a general 48-hour cutoff on direct-sale claims and this page does not shorten any statutory limitation, cancellation, warranty or defect-reporting period. Report problems promptly to preserve evidence, but later-discovered defects and non-delivery must be assessed under the agreement and applicable law.</p></section>
      <section><h2>4. Payment safety and failed transactions</h2><p>For direct purchases, the buyer pays the vendor using the method agreed between them. Verify the recipient before paying and confirm the payment in your own bank or mobile-money account. A screenshot or message from the other party is not proof that funds have arrived. Kejetia cannot reverse a transfer it did not process. If you suspect fraud or an unauthorised transfer, contact your bank or payment provider immediately and report the concern to support.</p><p>Kejetia may separately process platform-service payments such as vendor subscriptions and paid promotions. For those payments, keep the provider reference and contact support if a payment is duplicated, unauthorised, debited without the service being activated, or remains unresolved. Platform-service refunds are governed by the terms disclosed for that service, applicable law and the provider’s processing rules.</p></section>
      <section><h2>5. Historical platform-managed transactions</h2><p>If you have a historical transaction that was actually processed through an older Kejetia checkout, use the terms and payment status shown for that specific transaction and contact support with its reference. Do not assume this legacy process applies to a new marketplace listing. A refund is not complete until the relevant payment provider confirms its status.</p></section>
      <section><h2>6. Complaints and platform review</h2><p>If a vendor does not respond, a product may be unsafe or counterfeit, or you suspect fraud, email <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. Include the listing URL or vendor/shop name, date, agreed terms, transaction reference if safe to share, and relevant evidence. Never send a PIN, password, one-time code or full card details.</p><p>Kejetia may investigate whether platform rules were breached and may remove listings, restrict accounts or refer concerns to appropriate providers or authorities where lawful. Such action does not guarantee a private-sale refund or replace any right to contact a payment provider, regulator or court.</p></section>
      <section><h2>7. Changes and mandatory rights</h2><p>This guidance may be updated as marketplace features or legal obligations change. It is effective 16 December 2026. Applicable law prevails over any inconsistent wording, and no provision limits a right or remedy that cannot lawfully be excluded.</p><p><strong>Contact:</strong> <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> · <a href="https://kejetiaonlinemall.com">kejetiaonlinemall.com</a></p></section>
    </article>
    <footer className="legal-footer"><Link className="button button-primary" href="/help">Visit Help Centre</Link><Link href="/seller-policies">Vendor policies</Link><Link href="/terms">Terms and conditions</Link></footer>
  </div></main>;
}
