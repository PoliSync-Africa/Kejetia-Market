import Link from "next/link";
import { ArrowLeft } from "lucide-react";

const effectiveDate = "1 November 2026";

export default function PrivacyPage() {
  return <main className="settings-page">
    <Link href="/policies" className="back-link"><ArrowLeft size={16}/> Back to Legal &amp; Policies</Link>
    <header className="settings-heading"><span className="section-kicker">KEJETIA MARKET · PRIVACY</span><h1>Privacy Policy</h1><p>Effective date: {effectiveDate}</p><p>How Kejetia Market Online Shopping Mall handles personal information when you browse, buy, sell, advertise or contact us.</p></header>
    <article className="settings-card legal-document">
      <p><strong>Policy status:</strong> This policy describes the intended categories and purposes of processing based on the platform&apos;s stated features. The operator must verify the actual production services, analytics, hosting, payment, email/SMS, advertising and retention configurations before publication. It is not a certification of legal compliance. Mandatory rights under applicable law remain unaffected.</p>
      <h2>1. Who this policy covers</h2>
      <p>This policy applies to buyers, individual sellers, retailers, wholesalers, company advertisers and visitors using Kejetia Market Online Shopping Mall (“Kejetia Market”, “we”, “us” or “the Platform”). It should be read with the Terms and Conditions, Cookie Policy, Seller Policies and advertiser terms.</p>
      <h2>2. Information we may process</h2>
      <ul>
        <li><strong>Account and contact details:</strong> name, email address, phone number, profile photo, login/session data, preferences and account role.</li>
        <li><strong>Seller and business information:</strong> shop details, business contact information, verification records, product listings, inventory, payout details and documents submitted for lawful verification.</li>
        <li><strong>Orders and transactions:</strong> cart, products purchased, order status, delivery address and instructions, tracking events, payment references, refund requests, commissions and settlement records. Payment-card or mobile-money credentials should be handled by the configured payment provider and should not be requested by sellers or support staff.</li>
        <li><strong>Advertiser information:</strong> business identity and contact details, campaign creatives, targeting settings, billing references, delivery and performance reports, and review or moderation records.</li>
        <li><strong>Support and safety information:</strong> messages and attachments sent to support, complaints, return evidence, fraud reports, moderation decisions and security audit events.</li>
        <li><strong>Technical and preference data:</strong> device/browser information, IP and log data, essential session storage, and optional analytics or advertising preferences where configured and permitted.</li>
      </ul>
      <p>Please do not upload sensitive personal information unless it is genuinely necessary, requested through an authorised secure flow and lawful to provide.</p>
      <h2>3. Why we use information</h2>
      <p>We use information as necessary to create and secure accounts; show products; maintain carts; process orders and provider-verified payments; coordinate delivery; calculate the disclosed seller commission; manage refunds and disputes; verify sellers and advertisers; deliver and measure campaigns where enabled; provide support; prevent fraud and abuse; maintain accounting and audit records; improve reliability; and meet legal obligations. We do not claim to perform analytics or personalised advertising unless the relevant tools are configured and lawfully enabled.</p>
      <h2>4. Legal basis and choice</h2>
      <p>Depending on the activity and applicable law, processing may be necessary to provide a requested service or perform a contract, comply with a legal obligation, protect people and the Platform from fraud or security threats, pursue a legitimate operational purpose that does not override your rights, or rely on your consent. Where consent is required, you may withdraw it without affecting processing that lawfully occurred before withdrawal. We will explain any additional choice at the point where it is requested.</p>
      <h2>5. When information is shared</h2>
      <ul>
        <li><strong>Sellers:</strong> receive the order and delivery information reasonably needed to fulfil a buyer&apos;s order and handle legitimate after-sales requests.</li>
        <li><strong>Payment providers:</strong> receive the transaction, order, contact and payment details needed to process, authenticate, verify, reconcile, prevent fraud or refund a payment. The provider may process this information under its own privacy notice and contractual obligations. We do not ask you to share your card security code, mobile-money PIN or one-time payment authorisation code with Kejetia Market, sellers or support.</li>
        <li><strong>Delivery and logistics providers:</strong> receive necessary recipient, address and shipment information to deliver an order.</li>
        <li><strong>Technology and communications providers:</strong> may process data for hosting, database, storage, security, email, SMS, support or other services configured by the operator.</li>
        <li><strong>Advertisers:</strong> may receive campaign-level or aggregated performance information as configured. Buyer personal information is not provided to advertisers for unrelated direct marketing without an appropriate lawful basis and any required consent.</li>
        <li><strong>Authorities and professional advisers:</strong> information may be disclosed when required by law, valid legal process, safety needs or the establishment or defence of legal claims.</li>
      </ul>
      <p>We do not sell personal information as a business model. We require service providers and sellers with access to personal data to use it only for authorised purposes and protect it appropriately, subject to their applicable legal obligations.</p>
      <h2>6. Seller access to buyer information</h2>
      <p>Sellers must use buyer information only to process the relevant order, arrange delivery, provide requested support and meet lawful recordkeeping duties. They must not scrape, sell, disclose, export, profile or reuse it for unrelated marketing or contact after the transaction without a lawful basis and any required consent. Sellers must apply reasonable access controls and notify the Platform promptly of suspected exposure or misuse.</p>
      <h2>7. Cookies and local storage</h2>
      <p>Essential storage supports security, session continuity, cart functionality and the recording of your preferences. Optional analytics and advertising storage can be managed on the <Link href="/cookies">Cookie Preferences</Link> page. Those choices are stored in the browser and may not sync to other devices. Browser preferences alone do not prove that every optional tracking tool is technically disabled; the operator must ensure the application honours the recorded choice.</p>
      <h2>8. International processing and retention</h2>
      <p>Hosting, payment, communications or storage providers may process information in countries other than yours. Where required, the operator must use appropriate safeguards and explain material transfers. We retain information for as long as reasonably necessary for the stated purposes, including order fulfilment, fraud prevention, disputes, accounting and legal obligations, and then delete or de-identify it when appropriate. Actual retention periods must be defined by the operator and applied to production systems, backups and service providers.</p>
      <h2>9. Security</h2>
      <p>We intend to use appropriate administrative, technical and organisational safeguards, including server-side access controls, secure session handling, restricted access to secrets, payment verification and audit records. No internet service can guarantee absolute security. Keep credentials private and contact support promptly if you suspect unauthorised access. Do not send passwords, mobile-money PINs, OTPs or full payment-card security details to support.</p>
      <h2>10. Your privacy rights</h2>
      <p>Subject to applicable law and verification of your identity, you may be entitled to request access to, correction of, or deletion of personal information, object to or restrict certain processing, withdraw consent, or raise a complaint with the relevant data-protection authority. Some information may need to be retained for legal, security, transaction or dispute purposes. Contact <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> and state the nature of your request; do not email identity documents unless support confirms a secure, appropriate method.</p>
      <h2>11. Children</h2>
      <p>The marketplace is not intended to collect personal information from children in violation of applicable law. A parent or lawful guardian who believes a child has supplied information without appropriate authorisation should contact support. Age restrictions and consent requirements must be applied as required by law and the relevant service.</p>
      <h2>12. Changes and contact</h2>
      <p>We may update this Policy when our services, vendors, practices or legal obligations change. We will update the effective date and provide notice or obtain consent where required. General privacy questions and requests can be sent to <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. Before final legal publication, the operator should add its confirmed legal name, registered address, privacy contact and any required regulator-registration details.</p>
      <div className="settings-footer"><Link href="/cookies" className="button button-soft">Cookie Preferences</Link><Link href="/policies" className="button button-primary">All policies</Link></div>
    </article>
  </main>;
}
