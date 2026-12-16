import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Advertiser Terms and Policies",
  description: "Review advertising terms, promotion rules and business advertiser requirements for Kejetia Online Mall.",
  alternates: { canonical: new URL("/advertiser-legal", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Advertiser Terms and Policies",
    description: "Review advertising terms, promotion rules and business advertiser requirements for Kejetia Online Mall.",
    url: new URL("/advertiser-legal", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Advertiser Terms and Policies",
    description: "Review advertising terms, promotion rules and business advertiser requirements for Kejetia Online Mall.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

const headingStyle = { color: "#f05a00", fontSize: "15px", margin: "14px 0 5px" };

export default function AdvertiserLegalPage() {
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/policies"><ArrowLeft size={16}/> Back to Legal &amp; Policies</Link>
    <header className="legal-header"><span className="section-kicker"><Building2 size={15}/> LEGAL · 4 OF 4</span><h1>Business Advertising &amp; Promotions Terms</h1><p><strong>Kejetia Online Mall · Effective 16 December 2026</strong></p><p>Rules for business accounts, sponsored listings and paid advertising campaigns.</p></header>
    <article className="legal-document" style={{ fontSize: "12.5px", lineHeight: 1.55, maxWidth: 900 }}>
      <p id="terms">These terms apply to any company, organisation, sole trader or authorised representative (“Advertiser”) purchasing or submitting promotions through Kejetia Online Mall. They supplement the <Link href="/terms">Terms of Use</Link> and Privacy Policy. Creating a business account does not automatically approve a campaign or grant vendor permissions.</p>
      <section id="agreement"><h2 style={headingStyle}>1. Account and billing responsibility</h2><p id="security">Advertisers must provide accurate business, contact, billing and campaign information and be authorised to act for the named organisation. The advertiser is responsible for activity carried out through its account, keeping access secure and removing access for former staff. Campaign prices, placement, duration, start conditions and any additional charges must be shown before payment. Payment is required through the approved payment flow; a receipt alone does not guarantee publication.</p></section>
      <section id="advertising"><h2 style={headingStyle}>2. Content and approval</h2><p>Campaigns must be truthful, lawful, suitable for the selected placement and clearly identified as advertising where required. Advertisers are responsible for substantiating claims and obtaining rights to images, video, music, trademarks, testimonials and destination content. Misleading discounts, fake reviews, hidden fees, deceptive links, prohibited products, discriminatory content, malicious code and unlawful targeting are not allowed. Campaigns and creatives require the applicable review and approval before publication. We may reject, pause or remove content that is unsafe, unlawful, unpaid or inconsistent with the approved campaign.</p></section>
      <section id="delivery"><h2 style={headingStyle}>3. Creative specifications and delivery</h2><p>Upload media that meets the size, duration, format and placement limits shown in the campaign tool. Video advertisements are limited to 20 MB and 15 seconds. The campaign dashboard may show draft, pending review, approved, scheduled, active, paused, rejected, completed or removed status. A scheduled campaign will not start before its configured start time and required approval/payment. Unless a written campaign order expressly guarantees a measurable commitment, we do not guarantee impressions, clicks, sales, ranking or conversion results; reports may be estimates based on available data.</p></section>
      <section><h2 style={headingStyle} id="refunds">4. Cancellations, refunds and disputes</h2><p>These cancellation and refund terms apply only to fees paid to Kejetia Online Mall for advertising, promotions or related platform services; they do not govern purchases between marketplace buyers and vendors. Buyers and vendors negotiate and transact directly, and Kejetia does not collect or refund those purchase funds. Review campaign details and charges before confirming payment. If a campaign fails to start because of a platform-side error, contact support for review and an appropriate remedy. Refunds are not automatic for a campaign that has already delivered its agreed service, except where required by law or the displayed campaign terms. Refund timing depends on the payment provider and receiving bank or mobile-money operator. <span id="complaints">For a billing dispute, provide the campaign reference, payment reference and a short description to <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. Never email passwords, PINs or one-time codes.</span></p></section>
      <section id="privacy"><h2 style={headingStyle}>5. Privacy and intellectual property</h2><p>We may process advertiser account details, business information, campaign creatives, payment references, review decisions and performance data to administer accounts, review campaigns, deliver advertising, prevent fraud, provide support and meet legal obligations. Necessary information may be shared with contracted service and payment providers or authorities where legally required. Advertisers must have a lawful basis and any required notice or consent for personal data they submit or use. The advertiser retains its rights in submitted content and grants the limited permission needed to review, display and deliver the approved campaign.</p></section>
      <section><h2 style={headingStyle}>6. Changes and enforcement</h2><p>We may update campaign formats, placement availability, review standards and these terms, publishing a revised effective date when appropriate. Material changes do not remove accrued rights or override mandatory law. We may restrict or suspend campaigns or accounts to address credible fraud, security, policy or legal concerns. These terms are governed by applicable laws of Ghana, subject to mandatory legal protections.</p></section>
      <p id="cookies"><strong>Related documents:</strong> <Link href="/terms">Terms of Use</Link> · <Link href="/privacy">Privacy &amp; Cookie Policy</Link> · <Link href="/seller-policies">Vendor Terms</Link> · <Link href="/cookies">Cookie Preferences</Link>.</p>
    </article>
  </div></main>;
}
