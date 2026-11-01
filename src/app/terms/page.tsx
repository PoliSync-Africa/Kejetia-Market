import Link from "next/link";
import { ArrowLeft } from "lucide-react";

const effectiveDate = "1 November 2026";

export default function TermsPage() {
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Back to Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker">LEGAL · TERMS</span><h1>Terms and Conditions</h1><p>Effective date: {effectiveDate}</p><p>The rules for buyers, sellers, businesses and other users of Kejetia Market Online Shopping Mall.</p></header>
    <article className="settings-card legal-document">
      <p><strong>Important:</strong> These terms are drafted from the platform&apos;s stated product and payment rules. The operating legal entity, registered address, formal notice details and dispute forum must be confirmed by the operator, and the terms should receive qualified Ghanaian legal review before being relied on as final legal advice. Mandatory rights under applicable law are not waived by these terms.</p>
      <h2>1. About the platform</h2>
      <p>Kejetia Market Online Shopping Mall (“Kejetia Market”, “we”, “us” or “the Platform”) provides online marketplace tools through which buyers can discover products offered by independent sellers, retailers, wholesalers and other approved businesses. The Platform may provide product discovery, accounts, shopping carts, checkout, payment-provider connections, order records, seller tools, advertising, delivery updates and customer support.</p>
      <p>Unless a product page or checkout clearly identifies Kejetia Market as the seller, the relevant third-party seller—not the Platform—is responsible for the product, listing accuracy, authenticity, legal compliance, quality, warranty and fulfilment. The Platform remains responsible for obligations imposed on it by law or by its own express promises.</p>
      <h2>2. Who may use the Platform</h2>
      <p>You must have legal capacity to enter into the transaction and provide accurate, current registration and contact information. If you use the Platform for a company or another person, you confirm that you are authorised to act for them. Features may be limited by age, location, verification status, product restrictions or applicable law. Do not create misleading identities or accounts to evade a restriction.</p>
      <h2>3. Accounts and security</h2>
      <p>Keep your password, one-time passcodes, recovery links and session devices secure. Do not share authentication codes with sellers, delivery personnel or anyone claiming to be support. Notify us promptly through an official support channel if you suspect unauthorised access. You are responsible for keeping account and business information current, subject to rights and protections provided by law. We may request proportionate verification or restrict access where reasonably necessary to protect users, investigate suspected abuse or comply with legal obligations.</p>
      <h2>4. Listings, prices and availability</h2>
      <p>Sellers are responsible for accurate descriptions, images, condition, variants, stock, delivery terms and product prices. Listings and availability may change before an order is accepted. Review the item, seller, quantity, discounts, delivery details and final checkout summary before confirming. A displayed promotion is subject to its stated eligibility, dates, stock and conditions. We may correct an obvious listing or technical error and will handle affected orders fairly and in accordance with applicable law.</p>
      <h2>5. Orders and contract formation</h2>
      <p>Submitting an order is a request to purchase the listed goods. The order record, seller acceptance, payment status and any confirmation displayed by the Platform determine the transaction status under the applicable checkout flow. An order is not paid merely because a screenshot or transfer instruction is supplied; payment must be verified through the configured payment provider. If a seller cannot fulfil an order, the buyer will be informed and any amount refundable under the applicable policy will be handled through the appropriate payment and refund process.</p>
      <h2>6. Payments, fees and financial allocation</h2>
      <ul>
        <li>Checkout is displayed in Ghanaian cedis (GHS) where configured. The checkout summary is the authoritative statement of the amount requested for that order.</li>
        <li>The buyer&apos;s payable amount includes the merchandise subtotal after applicable discounts and the disclosed shipping or delivery charges. The platform commission is charged to seller proceeds and is not added as a separate buyer commission.</li>
        <li>The standard marketplace commission is 3.7% of eligible seller merchandise proceeds for a successful purchase, subject to the applicable seller terms and any clearly disclosed transaction-specific agreement.</li>
        <li>Tax collection is currently disabled; the configured tax amount is GHS 0.00. We will not represent tax as collected unless an approved tax policy and verified collection and remittance process have been implemented and disclosed.</li>
        <li>Payment providers may apply their own terms and processing rules. A ledger entry or displayed allocation does not by itself prove that an external transfer or payout has occurred.</li>
      </ul>
      <p>Do not pay a seller or purported support agent outside the Platform&apos;s official payment flow for a Platform-originated order. Do not rely on payment screenshots as proof of settlement.</p>
      <h2>7. Delivery and order tracking</h2>
      <p>Delivery estimates are estimates unless expressly guaranteed. Sellers must provide accurate fulfilment and tracking information, and buyers should keep their contact and delivery details current. Report non-delivery, damage, missing items or incorrect tracking through the order record or official support channel. An order must not be marked delivered unless delivery has actually occurred.</p>
      <h2>8. Cancellations, returns and refunds</h2>
      <p>Cancellation, return, replacement, refund and dispute requests are governed by our <Link href="/legal/returns">Returns, Refunds, Cancellations and Disputes Policy</Link> and any applicable transaction-specific terms. A standard reporting window does not extinguish a mandatory statutory right, warranty or remedy. No term in these Conditions removes consumer rights that cannot lawfully be excluded.</p>
      <h2>9. Seller and business obligations</h2>
      <p>Sellers must be authorised to sell their products, comply with applicable laws and product-safety requirements, maintain accurate stock and pricing, fulfil accepted orders, honour valid remedies and protect buyer information. Businesses using advertising services must comply with the applicable advertiser agreement, campaign rules, billing terms and intellectual-property requirements. Read the <Link href="/seller-policies">Seller Policies</Link> and <Link href="/advertiser-legal">Advertiser Terms and Policies</Link>.</p>
      <h2>10. Acceptable use and prohibited conduct</h2>
      <p>You must not use the Platform for fraud, money laundering, unlawful sales, counterfeit or stolen goods, harassment, discrimination, fake reviews, review manipulation, deceptive pricing, unauthorised data collection, infringement, malicious uploads, payment manipulation or interference with platform security. You must not bypass platform fees or safeguards by moving Platform-originated transactions off-platform. We may investigate credible reports and take proportionate action.</p>
      <h2>11. User content and intellectual property</h2>
      <p>You retain rights you hold in content you submit. You grant the Platform a limited, non-exclusive permission to host, reproduce, adapt for technical display, and show that content as reasonably necessary to operate, promote and secure the service in accordance with your settings and applicable law. You confirm you have permission to submit the content and that it does not unlawfully infringe another person&apos;s rights. Report suspected infringement through official support.</p>
      <h2>12. Privacy and cookies</h2>
      <p>Our <Link href="/privacy">Privacy Policy</Link> explains how personal information is handled. The <Link href="/cookies">Cookie Policy and Preferences</Link> describes optional browser storage choices. Seller access to buyer information is limited to legitimate order fulfilment, support and legal obligations; it must not be reused for unrelated marketing without a lawful basis and any required consent.</p>
      <h2>13. Moderation, suspension and service availability</h2>
      <p>We may remove content, restrict listings, pause a transaction, request verification or suspend features where reasonably necessary to address safety, suspected fraud, policy breaches, technical risks or legal requirements. Where appropriate, we will provide a reason and a way to request review; urgent action may be taken first to protect users or comply with law. The Platform may change or interrupt features for maintenance, security or operational reasons. We do not promise uninterrupted or error-free availability.</p>
      <h2>14. Disputes and complaints</h2>
      <p>Contact support with the relevant account, order, listing or campaign reference and a clear explanation of the issue. We may request proportionate evidence and review relevant transaction records. Nothing in this process prevents you from using a regulator, payment-provider dispute process, court or other remedy available under applicable law.</p>
      <h2>15. Liability and non-excludable rights</h2>
      <p>To the extent permitted by law, each user is responsible for their own conduct and obligations. Nothing in these Conditions excludes or limits liability, consumer protection or remedies where such exclusion or limitation is unlawful. Any legally required limitations, exclusions or remedies must be interpreted consistently with applicable law.</p>
      <h2>16. Changes to these Conditions</h2>
      <p>We may update these Conditions to reflect changes in services, operations, security or law. We will update the effective date and provide notice or request renewed acceptance where required. Changes do not retroactively remove accrued rights or override mandatory law.</p>
      <h2>17. Governing law and contact</h2>
      <p>These Conditions are intended to operate consistently with applicable laws of Ghana and any mandatory laws that apply to a particular user or transaction. The operator must confirm the contracting legal entity, registered address, official legal-notice contact and appropriate dispute forum before final publication. For general support, contact <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. Do not send passwords, PINs or one-time codes by email.</p>
      <div className="settings-footer"><Link href="/privacy" className="button button-soft">Privacy Policy</Link><Link href="/policies" className="button button-primary">All policies</Link></div>
    </article>
  </main>;
}
