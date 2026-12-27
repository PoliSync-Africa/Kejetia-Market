import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: "Read the terms governing use of Kejetia Online Mall and its marketplace services.",
  alternates: { canonical: new URL("/terms", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Terms and Conditions",
    description: "Read the terms governing use of Kejetia Online Mall and its marketplace services.",
    url: new URL("/terms", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms and Conditions",
    description: "Read the terms governing use of Kejetia Online Mall and its marketplace services.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

const effectiveDate = "16 December 2026";
const headingStyle = { color: "#f05a00", fontSize: "15px", margin: "14px 0 5px" };

export default function TermsPage() {
  return <main className="settings-page">
    <Link href="/policies" className="back-link"><ArrowLeft size={16}/> Back to Legal &amp; Policies</Link>
    <header className="settings-heading"><span className="section-kicker">LEGAL · 1 OF 4</span><h1>Terms of Use &amp; Marketplace Rules</h1><p>Effective date: {effectiveDate}</p><p>Short guide to using Kejetia Online Mall. Please read before using the platform.</p></header>
    <article className="settings-card legal-document" style={{ fontSize: "12.5px", lineHeight: 1.55, maxWidth: 900 }}>
      <p>These terms apply to Kejetia Market Online Shopping Mall (“Kejetia Online Mall”, “we”, “us” or “the Platform”). By accessing an account or using the Platform, you agree to these terms and the relevant policies. Mandatory rights under applicable law are not waived.</p>
      <h2 style={headingStyle}>1. Marketplace role</h2>
      <p>Kejetia Online Mall helps buyers discover products and contact independent vendors and businesses. For ordinary listings, buyers and vendors arrange the sale, price, payment, collection or delivery directly. Contacting a vendor is an enquiry, not a platform checkout order. The vendor is responsible for product authenticity, condition, descriptions, stock, pricing, warranties, fulfilment and agreed remedies. Kejetia Online Mall does not collect direct-sale proceeds, does not verify direct payments and does not promise recovery of money paid directly to a vendor. Any legacy transaction actually processed through platform checkout remains governed by its displayed transaction terms.</p>
      <h2 style={headingStyle}>2. Accounts and acceptable use</h2>
      <p>Provide accurate account and contact details, keep credentials and verification codes private, and promptly report suspected unauthorised access. You must have legal capacity to use the service and authority to act for any business you represent. Do not impersonate others, evade restrictions, upload unlawful or infringing content, sell prohibited or counterfeit goods, manipulate reviews, deceive buyers, harass users, collect data without authority or interfere with platform security. We may investigate credible reports and take proportionate action, including removing content or restricting accounts.</p>
      <h2 style={headingStyle}>3. Listings, payments and subscriptions</h2>
      <p>Vendors must keep listings, prices, stock and product details accurate. Buyers should confirm the final price, availability, payment method and delivery terms directly with the vendor before paying. New open-marketplace sales have no per-sale platform commission. Vendor access costs GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately). Newly approved vendors receive a 30-day trial; seven-day advance renewal reminders apply. Shops and listings are hidden at expiry until a renewal is verified; there is no grace period. Historical order and financial records remain unchanged. Paid promotions are separate services and must be paid for through the displayed approved payment flow.</p>
      <h2 style={headingStyle} id="returns">4. Returns, refunds and disputes</h2>
      <p>Kejetia Online Mall does not operate buyer checkout for ordinary marketplace listings and does not collect, hold, transfer or refund the purchase price for those direct buyer–seller transactions. Buyers must contact the vendor to agree any cancellation, return, repair, replacement or refund and must pay or receive money directly from the vendor. The vendor must honour the agreement and all non-excludable legal rights. Kejetia may review reports, moderate listings, preserve relevant platform records or help users communicate, but this is not a platform refund service and does not guarantee recovery of direct payments. Refunds for Kejetia platform charges (such as subscriptions or paid promotions) are separate and governed by the terms disclosed for that service. Historical transactions actually processed through a legacy platform checkout remain subject to their transaction-specific terms. Report suspected fraud, unsafe products or unresolved concerns to <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>.</p>
      <h2 style={headingStyle} id="support">5. Platform content, service and support</h2>
      <p>You retain rights in content you own, while allowing us to host and display submitted listings and campaign materials as needed to operate the service. Do not submit content you lack permission to use. We work to keep the Platform available but cannot promise uninterrupted service or guarantee a vendor’s conduct, sales results or product quality. Nothing in these terms excludes liability or a remedy that cannot lawfully be excluded.</p>
      <h2 style={headingStyle}>6. Changes and governing law</h2>
      <p>We may update these terms and will publish a revised effective date or provide notice where appropriate. Changes do not remove accrued rights or override mandatory law. These terms are governed by applicable laws of Ghana, subject to any mandatory consumer protections. For help, use the <Link href="/support/ai">Kejetia AI Support</Link>, <Link href="/help">Help Centre</Link>, WhatsApp support or the email above.</p>
      <p><strong>Related documents:</strong> <Link href="/privacy">Privacy &amp; Cookie Policy</Link> · <Link href="/seller-policies">Vendor Terms</Link> · <Link href="/advertiser-legal">Advertising Terms</Link> · <Link href="/cookies">Cookie preferences</Link>.</p>
    </article>
  </main>;
}
