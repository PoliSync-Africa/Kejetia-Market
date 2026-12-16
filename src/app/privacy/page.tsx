import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";


export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Learn how Kejetia Online Mall handles personal information, account data and privacy rights.",
  alternates: { canonical: new URL("/privacy", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Privacy Policy",
    description: "Learn how Kejetia Online Mall handles personal information, account data and privacy rights.",
    url: new URL("/privacy", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy",
    description: "Learn how Kejetia Online Mall handles personal information, account data and privacy rights.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};


const effectiveDate = "16 December 2026";
const headingStyle = { color: "#f05a00", fontSize: "15px", margin: "14px 0 5px" };

export default function PrivacyPage() {
  return <main className="settings-page">
    <Link href="/policies" className="back-link"><ArrowLeft size={16}/> Back to Legal &amp; Policies</Link>
    <header className="settings-heading"><span className="section-kicker">LEGAL · 2 OF 4</span><h1>Privacy &amp; Cookie Policy</h1><p>Effective date: {effectiveDate}</p><p>What information we use, why we use it and the choices available to you.</p></header>
    <article className="settings-card legal-document" style={{ fontSize: "12.5px", lineHeight: 1.55, maxWidth: 900 }}>
      <p>This notice applies to Kejetia Market Online Shopping Mall (“Kejetia Online Mall”, “we”, “us” or “the Platform”), including buyers, vendors, business advertisers and visitors. We handle personal information in accordance with applicable data-protection law. This summary does not reduce any rights provided by law.</p>
      <h2 style={headingStyle}>1. Information we collect</h2>
      <p>Depending on how you use the Platform, information may include your name, email, phone number, account and verification details, profile and shop information, product listings, saved items, messages sent through platform features, support requests, complaint evidence, subscription and promotion payment references, historical transaction records, and technical logs such as device, browser, IP and session information. Payment credentials should be entered only into the authorised payment provider’s secure flow, not sent to vendors or support.</p>
      <h2 style={headingStyle}>2. How we use information</h2>
      <p>We use information to operate accounts and listings; connect buyers with vendors; enable buyers and vendors to contact each other and arrange direct sales; manage subscriptions and promotions; verify platform-service payments; respond to support requests; protect accounts; moderate content; investigate fraud and abuse; maintain accounting and audit records; improve reliability; and meet legal obligations. Kejetia does not process payment details for ordinary buyer-to-vendor purchases because those payments are arranged directly between the parties. We do not claim to run optional analytics or personalised advertising unless the relevant tools are enabled and lawfully used.</p>
      <h2 style={headingStyle}>3. When information is shared</h2>
      <p>We may share necessary information with vendors for a buyer-arranged transaction, payment providers for platform payments, delivery providers when relevant, contracted hosting and communications providers, professional advisers, or authorities where legally required or necessary to protect people and legal rights. Advertisers should receive only campaign information needed for the service; personal information is not sold to advertisers for unrelated marketing. We do not sell personal information.</p>
      <h2 style={headingStyle}>4. Storage, security and retention</h2>
      <p>We use reasonable administrative and technical safeguards, but no online service can guarantee absolute security. Access should be limited to authorised purposes. Information is retained for as long as reasonably needed for service delivery, account administration, safety investigations, dispute resolution, legal compliance and legitimate recordkeeping, then deleted or de-identified where appropriate. Retention may vary by record type and legal obligation.</p>
      <h2 style={headingStyle}>5. Your choices and rights</h2>
      <p>Depending on applicable law, you may request access to or correction of your information, ask about deletion or object to certain processing. We may need to verify your identity and may retain records where legally required or necessary to resolve a transaction or prevent fraud. Contact <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> to make a privacy request.</p>
      <h2 style={headingStyle} id="cookies">6. Cookies and browser storage</h2>
      <p>Essential storage supports security, session continuity and core preferences. Optional analytics or advertising storage should only operate where configured, permitted and consistent with your choice. Cookie preferences are stored on the device and may not synchronise across browsers. You can review or change them at any time using <Link href="/cookies">Cookie Preferences</Link>. Clearing browser storage may reset your saved choices.</p>
      <h2 style={headingStyle}>7. Updates and contact</h2>
      <p>We may update this notice and publish a new effective date when material changes occur. For privacy questions, use the official support email above. Never send passwords, mobile-money PINs, full card details or one-time authentication codes by email.</p>
      <p><strong>Related documents:</strong> <Link href="/terms">Terms of Use</Link> · <Link href="/seller-policies">Vendor Terms</Link> · <Link href="/advertiser-legal">Advertising Terms</Link> · <Link href="/cookies">Cookie Preferences</Link>.</p>
    </article>
  </main>;
}
