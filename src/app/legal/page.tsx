"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck, FileText } from "lucide-react";

export default function LegalPage() {
  return <main className="app-page">
    <div className="app-shell legal-page">
      <Link className="back-link" href="/account"><ArrowLeft size={16} /> Back to account creation</Link>
      <header className="legal-header">
        <span className="section-kicker"><FileText size={15} /> KEJETIA MARKET LEGAL CENTRE</span>
        <h1>Terms, agreements and platform policies</h1>
        <p><strong>Policy version: 27 October 2026.</strong> These documents explain the rules for buyers, sellers and businesses using Kejetia Market Online Mall. Read the sections relevant to you before accepting them at signup. We do not treat a checkbox as a substitute for making the terms available for review.</p>
        <p><strong>Important:</strong> This is the platform&apos;s published policy text and is not a substitute for advice from a Ghana-qualified lawyer. Before relying on it for live commerce, the operator should have it reviewed for Ghanaian consumer, electronic transactions, data protection, tax and payment-services requirements.</p>
      </header>

      <nav className="legal-index" aria-label="Legal documents">
        <h2>Contents</h2>
        <ol>
          <li><a href="#terms">Terms and Conditions</a></li>
          <li><a href="#buyer-agreement">Buyer Agreement</a></li>
          <li><a href="#seller-agreement">Seller Agreement</a></li>
          <li><a href="#refunds">Refunds, Returns and Cancellations</a></li>
          <li><a href="#privacy">Privacy and Personal Data</a></li>
          <li><a href="#security">Account and Platform Security</a></li>
          <li><a href="#delivery">Delivery and Order Tracking</a></li>
          <li><a href="#advertising">Advertising and Promotions</a></li>
          <li><a href="#complaints">Complaints, enforcement and contact</a></li>
          <li><Link href="/legal/support-policy">Legal Contracts and Customer Support Policy</Link></li>
          <li><Link href="/legal/seller-guide">Official Seller Guide &amp; Public Safety Standards</Link></li>
        </ol>
      </nav>

      <article className="legal-document">
        <section id="terms">
          <h2>1. Terms and Conditions</h2>
          <h3>1.1 About the service</h3>
          <p>Kejetia Market Online Mall is an online marketplace that helps buyers discover products and connect with sellers. Unless a checkout page expressly says otherwise, the seller—not the marketplace—is responsible for the accuracy, legality, quality, safety and fulfilment of the seller&apos;s products. Kejetia Market Online Mall may provide account tools, listing services, order records, payment-provider integrations, advertising placements and delivery tracking.</p>
          <h3>1.2 Eligibility and account information</h3>
          <p>You must provide accurate, current information, use an account you are authorised to control and keep your contact details updated. Seller accounts are restricted to adults aged 18 or older and may require identity and business verification. Do not impersonate another person, create accounts to evade enforcement, or submit false identity or business information. You are responsible for activity performed through your account, subject to applicable law and security incidents outside your reasonable control.</p>
          <h3>1.3 Orders, prices and availability</h3>
          <p>Product descriptions, seller identity, price, currency, stock, shipping charges, taxes and material restrictions should be reviewed before checkout. An order is subject to the confirmation shown by the platform and payment provider. A displayed listing is not a guarantee that stock remains available. If a material error, stock issue or suspected fraud affects an order, the platform or seller may pause or cancel it and communicate the reason and any applicable refund process.</p>
          <h3>1.4 Payments and platform fees</h3>
          <p>Payments are processed through the payment methods displayed at checkout. Payment-provider terms may also apply. Never send money outside the documented checkout flow in response to a request claiming to be from Kejetia Market Online Mall. The platform&apos;s standard marketplace commission is 2% of the merchandise subtotal on successful orders, excluding delivery charges. Newly registered sellers receive a 1.5% introductory rate for their first 90 days where account creation data is available. Sellers with at least GHS 20,000 in paid merchandise sales in the preceding 30 days also qualify for a 1.5% volume rate. The applicable rate is calculated at order creation; account data that cannot be verified defaults to the standard rate. Payment-processing charges, delivery charges and legally applicable taxes are separate and must be disclosed before payment. Promoted products do not incur a higher marketplace commission solely because they are promoted. No fee should be described as tax unless it is legally a tax.</p>
          <h3>1.5 Acceptable use and prohibited conduct</h3>
          <p>You may not use the service to sell illegal, stolen, counterfeit, unsafe or misrepresented goods; infringe intellectual-property rights; manipulate reviews or orders; scrape or attack the service; distribute malware; harass or threaten users; evade payment; misuse personal information; or interfere with another user&apos;s access. Additional product categories may be restricted or removed to comply with law, payment-provider rules or safety requirements.</p>
          <h3>1.6 Content and intellectual property</h3>
          <p>You retain rights you hold in content you upload. You give Kejetia Market Online Mall a limited, non-exclusive permission to host, reproduce, resize, display and distribute your listing content as reasonably needed to operate, secure and promote the marketplace. You must have the rights and permissions needed to upload that content. You must not upload another person&apos;s private information or images without a lawful basis.</p>
          <h3>1.7 Suspension, changes and availability</h3>
          <p>We may investigate reports, restrict listings, hold features, suspend accounts or remove content where there is a credible safety, fraud, legal or policy concern. Where reasonably possible, we will explain material action and provide a way to appeal; urgent protective action may occur first. The service may change or be temporarily unavailable for maintenance, security or operational reasons. Material changes to these terms should be communicated and, where required, renewed consent obtained.</p>
          <h3>1.8 Liability and governing law</h3>
          <p>Nothing in these terms excludes a consumer right or liability that cannot lawfully be excluded. To the extent permitted by law, users remain responsible for their own products, representations, fulfilment and conduct. These terms are intended to operate under the laws of Ghana, subject to mandatory protections and the jurisdiction of competent courts. Any limitation of liability must be interpreted only to the extent legally enforceable.</p>
        </section>

        <section id="buyer-agreement">
          <h2>2. Buyer Agreement</h2>
          <ul>
            <li>Review the seller, product condition, specifications, total price, delivery charges and estimated delivery information before paying.</li>
            <li>Provide a correct recipient name, contact number and delivery location. Share delivery information only for fulfilment and support purposes.</li>
            <li>Pay through the checkout methods shown. A pending payment is not a successful payment; do not submit duplicate payments without checking the transaction status.</li>
            <li>Keep order confirmations, receipts, messages and delivery records. Report non-delivery, damage, incorrect goods, suspected counterfeits or unauthorised payments promptly.</li>
            <li>Do not falsely claim non-delivery, abuse chargebacks or threaten sellers to obtain an improper benefit.</li>
            <li>Where an order contains items from multiple sellers, each seller may fulfil their own portion and tracking information may differ by seller.</li>
          </ul>
          <p>Buyers may contact support to dispute an order. The platform may request relevant evidence from both parties and coordinate with the payment provider, without guaranteeing a particular outcome outside the applicable policy or law.</p>
        </section>

        <section id="seller-agreement">
          <h2>3. Seller Agreement</h2>
          <h3>3.1 Seller duties</h3>
          <ul>
            <li>Provide truthful legal name, contact details, business type and requested verification information. Keep them current and respond to legitimate verification requests.</li>
            <li>List only goods you are authorised to sell. Use accurate descriptions, genuine images, correct stock and transparent pricing; disclose used, refurbished, damaged or otherwise material condition.</li>
            <li>Honour confirmed orders, package goods safely, dispatch within the stated timeframe and update tracking accurately. Do not mark an order delivered before delivery occurs.</li>
            <li>Respond professionally to buyers and cooperate with reasonable dispute, safety, refund and fraud investigations.</li>
            <li>Comply with applicable tax, licensing, product-safety, consumer-protection, data-protection and intellectual-property obligations.</li>
            <li>Do not use fake orders, paid or fabricated reviews, misleading discounts, keyword spam, duplicate listings or off-platform payment requests to evade platform controls.</li>
          </ul>
          <h3>3.2 Fees and settlement</h3>
          <p>Applicable listing, transaction, advertising, payment-processing and withdrawal fees must be disclosed in the relevant seller interface or fee schedule before the seller commits to them. The standard marketplace commission is 2% of merchandise value on successful orders, excluding delivery charges. Eligible new sellers receive 1.5% for their first 90 days, and sellers with at least GHS 20,000 in paid merchandise sales in the preceding 30 days qualify for the 1.5% volume rate. Promoted products do not incur a higher commission solely because they are promoted. Payment-provider charges, taxes, refunds, reversals and reserves may affect net settlement and should be itemised where the system supports it. Sellers must not represent a provisional balance as cleared funds.</p>
          <h3>3.3 Holds and enforcement</h3>
          <p>Funds or listings may be temporarily held or restricted when reasonably necessary to investigate suspected fraud, chargebacks, unsafe goods, identity mismatches or legal obligations. The platform should communicate the reason and review path where legally permitted. Sellers may appeal enforcement with relevant evidence. A seller must not create another account to bypass a restriction.</p>
          <h3>3.4 Seller status</h3>
          <p>Creating a buyer account or choosing a seller business type does not itself guarantee seller approval. Selling tools may remain locked until the seller completes onboarding and verification. A seller is responsible for its own business operations and any staff or agents acting on its behalf.</p>
        </section>

        <section id="refunds">
          <h2>4. Refunds, Returns and Cancellations Policy</h2>
          <h3>4.1 Before dispatch</h3>
          <p>A buyer may request cancellation before dispatch. Cancellation depends on the order status, seller fulfilment activity, payment-provider rules and applicable law. If an order is cancelled and payment was collected, any due refund should be initiated through the original payment channel where practicable.</p>
          <h3>4.2 Incorrect, damaged, defective or undelivered goods</h3>
          <p>Contact support as soon as possible and provide the order reference, a description of the issue and relevant photos or tracking evidence where safe and appropriate. Do not send payment-card details, passwords or one-time codes. The platform may request information from the seller and delivery provider. Remedies may include replacement, return, partial refund or full refund, depending on the facts, seller policy, payment status and applicable law.</p>
          <h3>4.3 Change of mind and product-specific terms</h3>
          <p>Change-of-mind returns may depend on the seller&apos;s clearly disclosed return terms, the product type and applicable law. Sellers must not use a “no refunds” statement to remove mandatory consumer rights. Hygiene, personalised, perishable or digital goods may have different lawful conditions, but any exclusions must be disclosed before purchase and cannot override mandatory rights.</p>
          <h3>4.4 Refund timing and fees</h3>
          <p>After a refund is approved and submitted, the time for funds to appear depends on the payment provider, bank or mobile-money operator. Kejetia Market Online Mall cannot guarantee a provider&apos;s processing time. Any non-refundable payment-provider or service fee must be disclosed before payment and handled consistently with applicable law; no deduction may unlawfully reduce a consumer&apos;s entitlement.</p>
          <h3>4.5 Advertising and other services</h3>
          <p>Advertising or promotion purchases should show the placement, duration, price, start conditions and cancellation/refund terms before payment. If a paid campaign fails to start because of a platform-side error, contact support for review and an appropriate remedy. Refunds are not automatically guaranteed for a campaign that has already delivered its agreed service, except where required by law or the disclosed campaign terms.</p>
          <h3>4.6 How to request a refund</h3>
          <p>Use the order details or the platform&apos;s available support channel and include the order reference, payment reference, reason and supporting evidence. Do not post sensitive identity or payment information publicly. Keep the original receipt until the issue is resolved.</p>
        </section>

        <section id="privacy">
          <h2>5. Privacy and Personal Data Policy</h2>
          <h3>5.1 Information collected</h3>
          <p>Depending on how you use the service, the platform may process your name, email, phone number, login/session data, account role, seller business type, verification details submitted by sellers, profile and listing content, orders, delivery details, support messages, payment status/reference, security logs and consent records. Payment card or mobile-money credentials should be handled by the relevant payment provider rather than stored directly by the marketplace unless a properly secured and compliant integration expressly requires otherwise.</p>
          <h3>5.2 Purposes and legal basis</h3>
          <p>Information is used to create and secure accounts, verify sellers, process orders, coordinate delivery, provide support, prevent fraud, comply with legal obligations, maintain records and improve the service. Where consent is the basis for optional processing, you may withdraw it; withdrawal does not undo processing already lawfully performed or processing needed for another valid legal basis.</p>
          <h3>5.3 Sharing and retention</h3>
          <p>Information may be shared only as reasonably necessary with the relevant buyer or seller to complete an order, payment and delivery providers, hosting and security providers, support personnel, professional advisers, regulators or law enforcement where legally required. We do not promise that no sharing ever occurs. Information should be retained only as long as needed for the stated purpose, legal obligations, dispute handling and security, then deleted or de-identified where appropriate.</p>
          <h3>5.4 Security and your choices</h3>
          <p>Use a unique password and keep your one-time codes private. Access to sensitive information should be limited to authorised personnel and protected with appropriate technical and organisational measures. No online service can guarantee absolute security. You may request access to or correction of your personal information, ask about deletion or raise a privacy concern through the platform&apos;s support channel, subject to lawful retention duties and identity checks.</p>
          <h3>5.5 Seller handling of buyer data</h3>
          <p>Sellers may use buyer name, phone number and delivery location only to fulfil the relevant order, provide necessary after-sales support and meet legal obligations. Sellers must not sell, publish, reuse for unrelated marketing or retain buyer information indefinitely. Sellers must protect it from unauthorised access and report suspected exposure promptly.</p>
          <h3>5.6 Cookies and similar technologies</h3>
          <p>The platform may use essential cookies or local storage for sessions, cart continuity, security and preferences. If analytics or advertising technologies that require additional notice or consent are introduced, the platform should disclose their purpose and provide controls as required by law.</p>
        </section>

        <section id="security">
          <h2>6. Account and Platform Security Policy</h2>
          <ul>
            <li>Use a password of at least eight characters; a longer unique passphrase is recommended. Never share passwords or one-time verification codes.</li>
            <li>Sign out on shared devices and contact support promptly if you suspect account access you did not authorise.</li>
            <li>Kejetia Market Online Mall will not ask you to send your password or one-time code in a public listing, review or ordinary support message.</li>
            <li>Do not attempt unauthorised access, probe vulnerabilities against live users, bypass access controls, upload malware or interfere with service availability.</li>
            <li>Only submit identity information through designated account or verification forms. Do not place Ghana Card details, payment credentials or other sensitive data in public listings or product photos.</li>
            <li>Report suspicious listings, phishing, payment fraud, account compromise or suspected data exposure through the platform&apos;s support channel.</li>
          </ul>
          <p>Security measures reduce risk but cannot guarantee that a service will never be compromised. We may temporarily limit access or require re-verification to protect users and the marketplace.</p>
        </section>

        <section id="delivery">
          <h2>7. Delivery and Order Tracking Policy</h2>
          <p>Delivery estimates are estimates unless expressly confirmed otherwise. Buyers must provide accurate recipient and address details. Sellers must provide truthful dispatch and tracking information and ensure the delivery person is authorised to handle the order. When delivery details are entered, they may include the sender&apos;s name, phone number, vehicle registration and delivery time; these details should be used only for the order and should not be exposed publicly beyond what is reasonably needed.</p>
          <p>For multi-seller orders, tracking and delivery status may be maintained separately for each seller&apos;s package. A seller should mark a package delivered only after completion and provide accurate delivery evidence when requested. Buyers should report a missing or disputed delivery promptly. The platform may review available tracking, seller and buyer evidence before resolving a dispute.</p>
        </section>

        <section id="advertising">
          <h2>8. Advertising and Promotions Policy</h2>
          <p>Paid advertisements and promoted listings should be clearly identified as advertising. Advertisers must have rights to the text, images, videos, trademarks and other materials they submit and must not make deceptive, discriminatory, illegal or unsupported claims. Ads must comply with applicable law, platform safety rules and payment-provider requirements.</p>
          <p>Campaign planning should disclose available placements, supported media formats, audience or targeting controls, dates, duration, total price, any applicable taxes or fees, review requirements and cancellation/refund terms before payment. Campaign submission does not guarantee approval or a particular number of impressions, clicks or sales. The platform may reject, pause or remove ads that violate policy or law, and should communicate material decisions where reasonably possible.</p>
          <p>Advertisers must not upload personal data or target people using sensitive information without a lawful basis. Advertising performance metrics are estimates based on platform measurement and should not be treated as guaranteed business outcomes.</p>
        </section>

        <section id="complaints">
          <h2>9. Complaints, enforcement and contact</h2>
          <p>For order issues, seller conduct, privacy requests, security incidents or policy appeals, use the support/contact method displayed within Kejetia Market Online Mall and include relevant order or account references without including passwords, one-time codes or full payment credentials. We may need to verify your identity before discussing account information.</p>
          <p>Complaints should identify the issue, relevant dates and the resolution requested. We will review information reasonably available and may ask the other party or a service provider for evidence. Urgent threats to safety or suspected criminal activity should also be reported to the appropriate local authorities.</p>
          <p><strong>Policy owner:</strong> Kejetia Market Online Mall platform operator. The platform operator should publish a monitored legal/support email and business address here before public launch; do not assume an unverified contact address. These policies may be updated to reflect product or legal changes. The current version and effective date should be shown whenever the terms are presented for acceptance.</p>
        </section>
      </article>
      <footer className="legal-footer">
        <ShieldCheck size={18} />
        <p>When you are ready, return to signup and tick the required agreement box. The account cannot be created unless you actively agree.</p>
        <Link className="button button-primary" href="/account">Return to signup</Link>
      </footer>
    </div>
  </main>;
}
