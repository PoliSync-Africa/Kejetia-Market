import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";


export const metadata: Metadata = {
  title: "Vendor Policies",
  description: "Review vendor eligibility, shop requirements and marketplace listing policies for Kejetia Online Mall.",
  alternates: { canonical: new URL("/seller-policies", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Vendor Policies",
    description: "Review vendor eligibility, shop requirements and marketplace listing policies for Kejetia Online Mall.",
    url: new URL("/seller-policies", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vendor Policies",
    description: "Review vendor eligibility, shop requirements and marketplace listing policies for Kejetia Online Mall.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};


const headingStyle = { color: "#f05a00", fontSize: "15px", margin: "14px 0 5px" };

export default function SellerPoliciesPage() {
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/policies"><ArrowLeft size={16}/> Back to Legal &amp; Policies</Link>
    <header className="legal-header"><span className="section-kicker"><ShieldCheck size={15}/> VENDOR CENTRE · LEGAL 3 OF 4</span><h1>Vendor Policies</h1><p><strong>Kejetia Online Mall · Effective 16 December 2026</strong></p><p>A concise guide to vendor eligibility, subscriptions, listings and buyer interactions.</p></header>
    <article className="legal-document" style={{ fontSize: "12.5px", lineHeight: 1.55, maxWidth: 900 }}>
      <p>These terms apply to vendors using Kejetia Online Mall. They supplement the <Link href="/terms">Terms of Use</Link>, Privacy Policy and applicable law. Vendor status does not guarantee sales, buyer conduct or product quality.</p>
      <section><h2 style={headingStyle}>1. Eligibility and approval</h2><p>Vendors must be at least 21 years old and provide accurate identity, business, region and town/city details. Vendors may register from any of Ghana’s 16 regions; GPS location capture is optional. Additional verification may be requested where reasonably necessary. Registration does not guarantee approval; products may only be published after the vendor and relevant listings receive required approval.</p></section>
      <section><h2 style={headingStyle}>2. Subscription and renewal</h2><p>Vendor access costs GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately). Newly approved vendors receive a 30-day trial at no charge, starting when their first listing is approved. Seven-day advance reminders apply before trial or paid subscription expiry. There is no grace period: shops and listings are hidden when access expires and remain unavailable until renewal is verified through the approved payment flow. No per-sale platform commission applies to new direct sales. Historical order and financial records remain unchanged.</p></section>
      <section><h2 style={headingStyle}>3. Listings and product safety</h2><p>List only products you are authorised to sell. Keep titles, descriptions, images, condition, specifications, stock, prices, currency and delivery or collection terms accurate. Use images and trademarks only when you have permission. Counterfeit, stolen, unlawful, dangerous, prohibited or misleading listings are not allowed. Substantive listing edits may be sent for review before republication. We may reject, pause or remove content that breaches policy or law.</p></section>
      <section><h2 style={headingStyle}>4. Buyer contact, payment and fulfilment</h2><p>Kejetia Online Mall uses an open-marketplace model: buyers contact vendors directly, and both parties agree the final price, payment method, collection or delivery and any after-sales terms. Direct buyer–seller contact and payment are expressly permitted for open-marketplace listings; buyers and vendors arrange payment directly. Any legacy order actually processed through platform checkout remains subject to the payment status, order workflow and transaction-specific terms displayed for that order. Confirm payment in your own account before releasing goods; never ask for a buyer’s password, card security code, mobile-money PIN or one-time authorisation code. Fulfil the agreement you make, communicate delays and do not fabricate payment or delivery evidence.</p></section>
      <section><h2 style={headingStyle}>5. Returns, buyer data and conduct</h2><p>Before the buyer commits, clearly state your cancellation, return, exchange, warranty and remedy terms, and honour the agreement and all mandatory consumer rights. Buyers pay vendors directly; vendors are responsible for handling direct-sale complaints and any legally required refund, repair, replacement or other remedy. Kejetia does not collect the sale price and cannot reverse or promise to recover a direct payment. The Platform may review a complaint or take listing/account action, but does not operate a buyer refund process for direct sales. Refunds of Kejetia subscription or promotion fees are separate and follow the applicable platform-service terms. Use buyer data only for the legitimate enquiry, sale, delivery, support or legal purpose for which it was provided. Do not sell, scrape, disclose or reuse it for unrelated marketing without a lawful basis and any required consent. Treat users respectfully; fraud, harassment, fake reviews, deceptive pricing and attempts to bypass security are prohibited.</p></section>
      <section><h2 style={headingStyle}>6. Promotions and enforcement</h2><p>Paid promotions are separate from vendor subscriptions and require approved campaign content and confirmed payment. Advertisements must be truthful and comply with the <Link href="/advertiser-legal">Advertising Terms</Link>. We may investigate credible safety, fraud or policy reports and proportionately restrict accounts, shops, listings or promotions. You may contact <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> to raise a concern.</p></section>
      <p><strong>Related documents:</strong> <Link href="/terms">Terms of Use</Link> · <Link href="/privacy">Privacy &amp; Cookie Policy</Link> · <Link href="/advertiser-legal">Advertising Terms</Link>.</p>
    </article>
  </div></main>;
}
