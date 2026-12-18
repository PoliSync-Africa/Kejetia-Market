"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck, FileText } from "lucide-react";

export default function LegalPage() {
  return <main className="app-page">
    <div className="app-shell legal-page">
      <Link className="back-link" href="/policies"><ArrowLeft size={16} /> Back to Legal &amp; Policies</Link>
      <header className="legal-header">
        <span className="section-kicker"><FileText size={15} /> KEJETIA ONLINE MALL · LEGAL CENTRE</span>
        <h1>Terms, agreements and platform policies</h1>
        <p><strong>Policy version: 16 December 2026.</strong> These published platform terms and policies explain the rules for buyers, vendors and businesses using Kejetia Online Mall. Read the sections relevant to you before accepting them at signup; we do not treat a checkbox as a substitute for making the terms available for review. They apply from 16 December 2026 unless a policy states a different effective date and must be read with applicable vendor terms, advertiser terms and mandatory law. Historical legacy checkout transactions remain governed by the terms shown when submitted. Nothing in these policies excludes a right or remedy that cannot lawfully be excluded.</p>
      </header>

      <nav className="legal-index" aria-label="Legal documents">
        <h2>Contents</h2>
        <ol>
          <li><a href="#terms">Terms and Conditions</a></li>
          <li><a href="#buyer-agreement">Buyer Agreement</a></li>
          <li><a href="#seller-agreement">Vendor Agreement</a></li>
          <li><Link href="/legal/returns">Returns, Refunds, Cancellations and Disputes Policy</Link></li>
          <li><a href="#privacy">Privacy and Personal Data</a></li>
          <li><a href="#security">Account and Platform Security</a></li>
          <li><a href="#delivery">Delivery and Order Tracking</a></li>
          <li><a href="#advertising">Advertising and Promotions</a></li>
          <li><a href="#advertiser-agreement">Company Advertiser Agreement</a></li>
          <li><a href="#complaints">Complaints, enforcement and contact</a></li>
          <li><Link href="/legal/support-policy">Legal Contracts and Customer Support Policy</Link></li>
          <li><Link href="/legal/seller-guide">Official Vendor Guide &amp; Public Safety Standards</Link></li>
        </ol>
      </nav>

      <article className="legal-document">
        <section id="terms">
          <h2>1. Terms and Conditions</h2>
          <h3>1.1 About the service</h3>
          <p>Kejetia Online Mall is an open marketplace that helps buyers discover products and contact independent vendors. For open-marketplace listings, buyers and vendors agree directly on the sale, payment and delivery. The Platform provides discovery, listing, vendor subscription, contact, moderation and account services; contacting a vendor does not create a platform-managed order. Kejetia Online Mall remains responsible for its own services and legal obligations. Any legacy transaction actually submitted through platform checkout remains governed by the terms displayed for that checkout and applicable transaction policies.</p>
          <h3>1.2 Eligibility and account information</h3>
          <p>You must provide accurate, current information, use an account you are authorised to control and keep your contact details updated. Vendor accounts are restricted to adults aged 21 or older, must meet the platform’s shop-location requirements, and may require identity and business verification. Do not impersonate another person, create accounts to evade enforcement, or submit false identity or business information. You are responsible for activity performed through your account, subject to applicable law and security incidents outside your reasonable control.</p>
          <h3>1.3 Orders, prices and availability</h3>
          <p>For open-marketplace listings, contact the vendor to confirm availability, condition, price, payment, collection or delivery and other terms before agreeing to buy. A listing is not a guarantee that stock remains available. Contacting a vendor is an enquiry, not a platform order. If a separate legacy checkout transaction is used, its confirmation, payment status and applicable transaction terms govern that transaction.</p>
          <h3>1.4 Payments and platform fees</h3>
          <p>Buyers and vendors arrange payment directly for open-marketplace sales; Kejetia Online Mall does not collect those purchase funds, verify direct transfers, operate a payout process for them or promise refunds for direct payments. Buyers should verify the seller and agreed terms and never disclose PINs, passwords, card security codes or one-time codes. Vendor access remains subscription-based at GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately) through verified Paystack checkout. Newly approved vendors receive a 30-day trial from the approval of their first listing; existing vendors receive a one-time 30-day transition period. Trials and paid subscriptions receive a seven-day advance renewal reminder. There is no grace period after expiry: the shop and listings are hidden until Paystack confirms renewal. No per-sale platform commission applies to new sales; historical order and financial records remain unchanged. Any legacy checkout payment is subject to the provider terms and transaction terms shown at checkout. Any applicable tax or government charge must be disclosed where legally required.</p>
          <h3>1.5 Acceptable use and prohibited conduct</h3>
          <p>You may not use the service to sell illegal, stolen, counterfeit, unsafe or misrepresented goods; infringe intellectual-property rights; manipulate reviews or orders; scrape or attack the service; distribute malware; harass or threaten users; evade payment; misuse personal information; or interfere with another user&apos;s access. Additional product categories may be restricted or removed to comply with law, payment-provider rules or safety requirements.</p>
          <h3>1.6 Content and intellectual property</h3>
          <p>You retain rights you hold in content you upload. You give Kejetia Online Mall a limited, non-exclusive permission to host, reproduce, resize, display and distribute your listing content as reasonably needed to operate, secure and promote the marketplace. You must have the rights and permissions needed to upload that content. You must not upload another person&apos;s private information or images without a lawful basis.</p>
          <h3>1.7 Suspension, changes and availability</h3>
          <p>We may investigate reports, restrict listings, hold features, suspend accounts or remove content where there is a credible safety, fraud, legal or policy concern. Where reasonably possible, we will explain material action and provide a way to appeal; urgent protective action may occur first. The service may change or be temporarily unavailable for maintenance, security or operational reasons. Material changes to these terms should be communicated and, where required, renewed consent obtained.</p>
          <h3>1.8 Liability and governing law</h3>
          <p>Nothing in these terms excludes a consumer right or liability that cannot lawfully be excluded. To the extent permitted by law, users remain responsible for their own products, representations, fulfilment and conduct. These terms are intended to operate under the laws of Ghana, subject to mandatory protections and the jurisdiction of competent courts. Any limitation of liability must be interpreted only to the extent legally enforceable.</p>
        </section>

        <section id="buyer-agreement">
          <h2>2. Buyer Agreement</h2>
          <ul>
            <li>Review the vendor, product condition, specifications, total price, delivery charges and estimated delivery information before paying.</li>
            <li>Provide a correct recipient name, contact number and delivery location. Share delivery information only for fulfilment and support purposes.</li>
            <li>For an open-marketplace listing, agree payment terms directly with the vendor and verify the recipient before paying. If you use a separate legacy platform checkout, follow its displayed payment instructions and verify the provider-confirmed status.</li>
            <li>Keep order confirmations, receipts, messages and delivery records. Report non-delivery, damage, incorrect goods, suspected counterfeits or unauthorised payments promptly.</li>
            <li>Do not falsely claim non-delivery, abuse chargebacks or threaten vendors to obtain an improper benefit.</li>
            <li>Where an order contains items from multiple vendors, each vendor may fulfil their own portion and tracking information may differ by vendor.</li>
          </ul>
          <p>Buyers may contact support to dispute an order. The platform may request relevant evidence from both parties and coordinate with the payment provider, without guaranteeing a particular outcome outside the applicable policy or law.</p>
        </section>

        <section id="seller-agreement">
          <h2>3. Vendor Agreement</h2>
          <h3>3.1 Vendor duties</h3>
          <ul>
            <li>Provide truthful legal name, contact details, business type and requested verification information. Keep them current and respond to legitimate verification requests.</li>
            <li>List only goods you are authorised to sell. Use accurate descriptions, genuine images, correct stock and transparent pricing; disclose used, refurbished, damaged or otherwise material condition.</li>
            <li>For direct sales, confirm availability and terms with the buyer, then honour the agreement you make, including payment and delivery arrangements. Follow the platform workflow only for any legacy checkout order actually processed through it.</li>
            <li>Respond professionally to buyers and cooperate with reasonable dispute, safety, refund and fraud investigations.</li>
            <li>Comply with applicable tax, licensing, product-safety, consumer-protection, data-protection and intellectual-property obligations.</li>
            <li>Do not use fake orders, paid or fabricated reviews, misleading discounts, keyword spam, duplicate listings, impersonation or deceptive payment requests. Direct payment for open-marketplace sales is permitted and is not commission evasion.</li>
          </ul>
          <h3>3.2 Fees and settlement</h3>
          <p>Vendors pay a subscription of GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately) through verified Paystack checkout. Newly approved vendors receive a 30-day trial from the approval of their first listing; existing vendors receive a one-time 30-day transition period. Seven-day advance reminders apply to trials and paid subscriptions. There is no grace period after expiry, and the shop and listings remain hidden until verified renewal. No per-sale platform commission applies to new sales; historical financial records remain unchanged. Any other vendor fee or paid service must be disclosed before the vendor commits to it. For direct sales, vendors collect payment and arrange delivery themselves; Kejetia Online Mall does not hold or pay out those proceeds. Platform checkout settlement, refunds or disputes apply only to a legacy transaction actually processed through that flow.</p>
          <h3>3.3 Holds and enforcement</h3>
          <p>Funds or listings may be temporarily held or restricted when reasonably necessary to investigate suspected fraud, chargebacks, unsafe goods, identity mismatches or legal obligations. The platform should communicate the reason and review path where legally permitted. Vendors may appeal enforcement with relevant evidence. A vendor must not create another account to bypass a restriction.</p>
          <h3>3.4 Vendor status</h3>
          <p>Creating a buyer account or choosing a vendor business type does not itself guarantee vendor approval. Selling tools may remain locked until the vendor completes onboarding and verification. A vendor is responsible for its own business operations and any staff or agents acting on its behalf.</p>
        </section>

        <section id="refunds">
          <h2>4. Refunds, Returns and Cancellations Policy</h2>
          <h3>4.1 Direct-sale cancellations</h3>
          <p>For ordinary marketplace listings, buyers and vendors negotiate and complete the sale directly; Kejetia does not create a new checkout order, collect the purchase price or manage cancellation. Contact the vendor promptly and follow the agreed terms and mandatory law. This does not limit statutory cancellation rights.</p>
          <h3>4.2 Incorrect, damaged, defective or undelivered goods</h3>
          <p>For a direct sale, contact the vendor promptly and request a remedy under the agreed terms and applicable law. Kejetia does not collect the purchase price and cannot reverse or refund the direct payment. Support may receive reports, review available listing/account records and take proportionate action under platform rules, but does not guarantee a private-sale remedy. For a historical checkout transaction actually processed through Kejetia, contact support with the transaction reference and follow the terms shown for that transaction. Do not send payment-card details, passwords or one-time codes.</p>
          <h3>4.3 Change of mind and product-specific terms</h3>
          <p>For a direct marketplace purchase, change-of-mind returns depend on the terms agreed with the vendor, the product type and applicable law. Vendors must not use a “no refunds” statement to remove mandatory consumer rights. Kejetia does not operate a platform return or refund service for these sales. Product-specific exclusions must be disclosed before purchase and cannot override mandatory rights.</p>
          <h3>4.4 Platform-service refunds and payment fees</h3>
          <p>This section applies to fees paid to Kejetia for platform services such as vendor subscriptions and paid promotions, not to direct buyer–vendor purchases. Any refund of a platform-service fee is assessed under the terms disclosed for that service, applicable law and the payment provider&apos;s rules. Where a platform-service refund is approved, processing time depends on the provider and receiving bank or mobile-money operator; a refund is not complete until the provider confirms it. Provider fees do not automatically authorise a deduction from an amount a buyer is legally entitled to receive.</p>
          <h3>4.5 Advertising and other services</h3>
          <p>Advertising or promotion purchases should show the placement, duration, price, start conditions and cancellation/refund terms before payment. If a paid campaign fails to start because of a platform-side error, contact support for review and an appropriate remedy. Refunds are not automatically guaranteed for a campaign that has already delivered its agreed service, except where required by law or the disclosed campaign terms.</p>
          <h3>4.6 Direct-sale complaints and platform-fee refund requests</h3>
          <p>For a marketplace purchase, contact the vendor directly about the sale, cancellation, return or refund. Kejetia cannot refund or reverse money paid directly to a vendor. To request review of a subscription or promotion fee paid to Kejetia, contact support with the platform-service reference, payment reference, reason and relevant evidence. Do not post sensitive identity or payment information publicly. Keep the original receipt until the issue is resolved.</p>
        </section>

        <section id="privacy">
          <h2>5. Privacy and Personal Data Policy</h2>
          <h3>5.1 Information collected</h3>
          <p>Depending on how you use the service, the platform may process your name, email, phone number, login/session data, account role, vendor business type, verification details submitted by vendors, profile and listing content, orders, delivery details, support messages, payment status/reference, security logs and consent records. Payment card or mobile-money credentials should be handled by the relevant payment provider rather than stored directly by the marketplace unless a properly secured and compliant integration expressly requires otherwise.</p>
          <h3>5.2 Purposes and legal basis</h3>
          <p>Information is used to create and secure accounts, verify vendors, process orders, coordinate delivery, provide support, prevent fraud, comply with legal obligations, maintain records and improve the service. Where consent is the basis for optional processing, you may withdraw it; withdrawal does not undo processing already lawfully performed or processing needed for another valid legal basis.</p>
          <h3>5.3 Sharing and retention</h3>
          <p>Information may be shared only as reasonably necessary with the relevant buyer or vendor, payment providers, delivery providers, customer-support providers, professional advisers and authorities where legally required. Payment providers receive the transaction and related information needed to process, authenticate, verify, prevent fraud, reconcile or refund payments and handle disputes. They may process information under their own privacy notices and contractual obligations. We do not ask users to disclose mobile-money PINs, card security codes or one-time payment authorisation codes to vendors or support. Information is retained only as reasonably necessary for the stated purposes, legal obligations, transaction records and dispute handling, then deleted or de-identified where appropriate.</p>
          <h3>5.4 Security and your choices</h3>
          <p>Use a unique password and keep your one-time codes private. Access to sensitive information should be limited to authorised personnel and protected with appropriate technical and organisational measures. No online service can guarantee absolute security. You may request access to or correction of your personal information, ask about deletion or raise a privacy concern through the platform&apos;s support channel, subject to lawful retention duties and identity checks.</p>
          <h3>5.5 Vendor handling of buyer data</h3>
          <p>Vendors may use buyer name, phone number and delivery location only to fulfil the relevant order, provide necessary after-sales support and meet legal obligations. Vendors must not sell, publish, reuse for unrelated marketing or retain buyer information indefinitely. Vendors must protect it from unauthorised access and report suspected exposure promptly.</p>
          <h3>5.6 Cookies and similar technologies</h3>
          <p>The platform may use essential cookies or local storage for sessions, cart continuity, security and preferences. If analytics or advertising technologies that require additional notice or consent are introduced, the platform should disclose their purpose and provide controls as required by law.</p>
        </section>

        <section id="security">
          <h2>6. Account and Platform Security Policy</h2>
          <ul>
            <li>Use a password of at least eight characters; a longer unique passphrase is recommended. Never share passwords or one-time verification codes.</li>
            <li>Sign out on shared devices and contact support promptly if you suspect account access you did not authorise.</li>
            <li>Kejetia Online Mall will not ask you to send your password or one-time code in a public listing, review or ordinary support message.</li>
            <li>Do not attempt unauthorised access, probe vulnerabilities against live users, bypass access controls, upload malware or interfere with service availability.</li>
            <li>Only submit identity information through designated account or verification forms. Do not place Ghana Card details, payment credentials or other sensitive data in public listings or product photos.</li>
            <li>Report suspicious listings, phishing, payment fraud, account compromise or suspected data exposure through the platform&apos;s support channel.</li>
          </ul>
          <p>Security measures reduce risk but cannot guarantee that a service will never be compromised. We may temporarily limit access or require re-verification to protect users and the marketplace.</p>
        </section>

        <section id="delivery">
          <h2>7. Delivery and Order Tracking Policy</h2>
          <p>Delivery estimates are estimates unless expressly confirmed otherwise. Buyers must provide accurate recipient and address details. Vendors must provide truthful dispatch and tracking information and ensure the delivery person is authorised to handle the order. When delivery details are entered, they may include the sender&apos;s name, phone number, vehicle registration and delivery time; these details should be used only for the order and should not be exposed publicly beyond what is reasonably needed.</p>
          <p>For multi-vendor orders, tracking and delivery status may be maintained separately for each vendor&apos;s package. A vendor should mark a package delivered only after completion and provide accurate delivery evidence when requested. Buyers should report a missing or disputed delivery promptly. The platform may review available tracking, vendor and buyer evidence before resolving a dispute.</p>
        </section>

        <section id="advertising">
          <h2>8. Advertising and Promotions Policy</h2>
          <p>Paid advertisements and promoted listings should be clearly identified as advertising. Advertisers must have rights to the text, images, videos, trademarks and other materials they submit and must not make deceptive, discriminatory, illegal or unsupported claims. Ads must comply with applicable law, platform safety rules and payment-provider requirements.</p>
          <p>Campaign details, placement, dates, duration, price, any applicable taxes or fees, review requirements and cancellation/refund terms will be shown before payment. Payment must be confirmed by the payment provider before a campaign is treated as paid. Campaigns remain subject to content review, eligibility requirements and applicable law; payment alone does not guarantee approval or publication. A campaign may be scheduled for a future start date. The Platform may reject, pause or remove an advertisement that violates policy or law and will communicate material decisions where reasonably practicable. Campaign submission does not guarantee a particular number of impressions, clicks or sales.</p>
          <p>Advertisers must not upload personal data or target people using sensitive information without a lawful basis. Advertising performance metrics are estimates based on platform measurement and should not be treated as guaranteed business outcomes.</p>
        </section>

        <section id="advertiser-agreement">
          <h2>9. Company Advertiser Agreement and Campaign Billing</h2>
          <h3>9.1 Company authority and account information</h3>
          <p>The person registering a company account confirms that they are authorised to represent the business and that the company name, contact details, country, category, website and registration details supplied are accurate to the best of their knowledge. Keep those details current and respond to reasonable verification requests. An application may be held, restricted or declined if details are materially incomplete, misleading, unlawful or associated with fraud.</p>
          <h3>9.2 Campaign submission, payment before review and launch</h3>
          <p>A campaign is treated as paid only after the payment provider confirms the transaction. Payment does not guarantee advertiser verification, creative approval or publication. Campaigns may remain pending while the Platform reviews the advertiser, content and placement. Approved campaigns will be activated or scheduled according to the dates and terms shown to the advertiser. If a campaign is not approved or cannot be delivered, the applicable cancellation and refund policy will apply.</p>
          <h3>9.3 Content rules and continuing moderation</h3>
          <p>Advertisers must have permission to use all text, images, logos, trademarks, offers and destination links in a campaign. Ads must be accurate, clearly identifiable as sponsored content, lawful in each intended market and compliant with applicable consumer, privacy, intellectual-property, financial-promotion and product-safety rules. Do not submit malware, phishing links, impersonation, fabricated endorsements, discriminatory content, deceptive prices, illegal goods, unsupported medical or financial claims, or content that exposes personal or confidential information without a lawful basis. Automated checks are not a guarantee of legal approval. Kejetia Online Mall may pause, limit, reject or remove a campaign after launch if a report, later check, payment reversal, legal obligation or policy concern requires action.</p>
          <h3>9.4 Pricing, payment and receipts</h3>
          <p>The price shown for a campaign, its placement, duration, dates, applicable taxes and any disclosed fees must be reviewed before checkout. If the quoted price or campaign details change, the company should review the revised amount before paying. Never send money to a personal account or outside the Platform&apos;s official checkout. Keep the payment reference and receipt for support requests. A campaign is treated as paid only after the payment provider confirms a successful transaction.</p>
          <h3>9.5 Scheduling, delivery and performance</h3>
          <p>Approved campaigns are delivered according to the agreed placement and scheduled dates, subject to availability, moderation, service interruptions and applicable law. The Platform may pause or stop delivery if payment is reversed, a campaign breaches policy or a legal or safety concern arises. Impressions, clicks, reach, conversions and sales are not guaranteed unless a separate written agreement expressly states otherwise.</p>
          <h3>9.6 Cancellations, refunds and disputes</h3>
          <p>If a paid campaign cannot launch because of a platform-side error, the company may contact support with its campaign ID and payment reference for investigation and an appropriate remedy. Refund eligibility depends on the facts, the amount of service already delivered, provider rules, the published Refunds, Returns and Cancellations Policy and mandatory law. A campaign that has already delivered may not be automatically refundable, but this clause does not remove any right that cannot lawfully be excluded. Refunds, where approved, are processed through the original payment channel where practicable and may take additional time to appear.</p>
          <h3>9.7 Company responsibility, access and termination</h3>
          <p>The company is responsible for its campaign claims, destination website, regulatory permissions, tax obligations and actions of staff or agents using its account. Keep login credentials secure and remove access for former staff. Kejetia Online Mall may request proof of authority, suspend campaign tools, hold or investigate suspicious transactions, or disable an account where reasonably necessary for security, fraud prevention, legal compliance or enforcement. Where reasonably possible, the company will be given a reason and a support or appeal route; urgent protective action may occur first.</p>
          <h3>9.8 Agreement and updates</h3>
          <p>By ticking the advertiser signup consent box and submitting the form, the company representative confirms they had an opportunity to open and read the linked Terms and Conditions, Privacy Policy, Advertising and Promotions Policy, Refunds and Cancellations Policy, Account and Platform Security Policy, and related platform rules. The policy version and consent timestamp are recorded with the signup request. Material changes will be published in the legal centre and renewed consent requested where required by law.</p>
        </section>

        <section id="complaints">
          <h2>10. Complaints, enforcement and contact</h2>
          <p>For order issues, vendor conduct, privacy requests, security incidents or policy appeals, use the support/contact method displayed within Kejetia Online Mall and include relevant order or account references without including passwords, one-time codes or full payment credentials. We may need to verify your identity before discussing account information.</p>
          <p>Complaints should identify the issue, relevant dates and the resolution requested. We will review information reasonably available and may ask the other party or a service provider for evidence. Urgent threats to safety or suspected criminal activity should also be reported to the appropriate local authorities.</p>
          <p><strong>Policy owner:</strong> Kejetia Online Mall platform operator. Official policy contact: support@kejetiaonlinemall.com. The Platform will publish material policy revisions with an updated effective date and will obtain renewed acceptance where required by law. The effective version presented to a user at acceptance governs, subject always to mandatory legal rights.</p>
        </section>
      </article>
      <footer className="legal-footer">
        <ShieldCheck size={18} />
        <p>When you are ready, return to signup and tick the required agreement box. The account cannot be created unless you actively agree.</p>
        <Link className="button button-primary" href="/signup">Return to signup</Link>
      </footer>
    </div>
  </main>;
}
