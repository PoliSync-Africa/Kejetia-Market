"use client";

import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Headphones, Scale } from "lucide-react";

export default function SupportPolicyPage() {
  return (
    <main className="app-page">
      <div className="app-shell legal-page">
        <Link className="back-link" href="/legal"><ArrowLeft size={16} /> Back to Legal Centre</Link>
        <header className="legal-header">
          <span className="section-kicker"><FileText size={15} /> KEJETIA ONLINE MALL · LEGAL CENTRE</span>
          <h1>Legal Contracts and Customer Support Policy</h1>
          <p><strong>Version 1.0 · Effective date: 1 November 2026</strong></p>
          <p>This policy sets standards for buyer and seller contracts, customer support, orders, payments, delivery, complaints, refunds, platform enforcement and legal escalation on Kejetia Online Mall.</p>

        </header>
        <nav className="legal-index" aria-label="Policy contents">
          <h2>Contents</h2>
          <ol>
            <li><a href="#purpose">Purpose and scope</a></li>
            <li><a href="#contract">Contract formation and acceptance</a></li>
            <li><a href="#role">Marketplace role</a></li>
            <li><a href="#support">Customer support standards</a></li>
            <li><a href="#buyer">Buyer obligations</a></li>
            <li><a href="#seller">Seller agreement</a></li>
            <li><a href="#business">Business customers and advertisers</a></li>
            <li><a href="#orders">Orders and payments</a></li>
            <li><a href="#delivery">Delivery and tracking</a></li>
            <li><a href="#refunds">Cancellations and refunds</a></li>
            <li><a href="#complaints">Complaints and dispute resolution</a></li>
            <li><a href="#security">Fraud, security and enforcement</a></li>
            <li><a href="#privacy">Privacy and records</a></li>
            <li><a href="#liability">Liability and interruptions</a></li>
            <li><a href="#law">Governing law and notices</a></li>
            <li><a href="#operations">Operational checklist</a></li>
          </ol>
        </nav>
        <article className="legal-document">
          <section id="purpose">
            <h2>1. Purpose and scope</h2>
            <p>This policy applies to users of Kejetia Online Mall, including buyers, individual sellers, registered businesses and advertisers, and to the website, accounts, listings, vendor contact, subscriptions, advertising and customer-support tools. Ordinary marketplace purchases are negotiated and paid directly between buyer and vendor; Kejetia does not provide buyer checkout for those sales.</p>
            <p>It is intended to establish clear responsibilities, consistent support practices, proportionate enforcement, secure handling of complaints and fair processes for addressing transaction disputes. It must be read with the Terms and Conditions, Privacy Policy, Returns and Refunds Policy, Seller Agreement, Advertising Terms and any service-specific agreement that applies to a transaction.</p>
          </section>
          <section id="contract">
            <h2>2. Contract formation and acceptance</h2>
            <h3>2.1 Access to terms</h3>
            <p>Users must be given reasonable access to the applicable terms before creating a binding transaction or purchasing a paid service. Where express consent is legally required, the Platform will seek that consent before the affected service begins.</p>
            <h3>2.2 Electronic records</h3>
            <p>Order confirmations, receipts, electronic notices, click-to-accept records and digital agreements may be used to document transactions and acceptance, subject to applicable law. The Platform should retain appropriate records for legal, operational and dispute-resolution purposes.</p>
            <h3>2.3 Changes</h3>
            <p>Material changes will be communicated through appropriate channels, such as account notices or email. Where required, users must accept revised terms before using the affected service. Changes do not retroactively remove accrued rights or override mandatory legal protections.</p>
            <h3>2.4 Document precedence</h3>
            <p>A transaction-specific agreement may take precedence over a general policy for that service, provided that it does not override mandatory law or another binding requirement. Any inconsistency should be referred for legal review rather than interpreted to remove a user&apos;s statutory rights.</p>
          </section>
          <section id="role">
            <h2>3. Role of the marketplace</h2>
            <p>Kejetia Online Mall provides digital marketplace services that help buyers discover goods and interact with sellers. Unless a listing or checkout expressly identifies the Platform as the seller, third-party sellers remain responsible for their own products, descriptions, pricing, legality, quality, authenticity, warranties and fulfillment.</p>
            <p>The Platform may provide search, listing, account verification, payment-provider integration, advertising, order records, tracking and support tools. A seller verification check does not guarantee the seller&apos;s future conduct, financial standing or product quality. The Platform remains responsible for obligations that applicable law or its own contractual promises place on it.</p>
          </section>
          <section id="support">
            <h2>4. Customer support standards</h2>
            <p>Support must be professional, respectful, impartial, accessible and evidence-led. Support personnel should verify account ownership before disclosing protected information, explain decisions in understandable language, avoid unsupported promises and record material case actions.</p>
            <h3>4.1 Official support</h3>
            <p>Primary support email: <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. The official customer support contact is support@kejetiaonlinemall.com. Users should not send passwords, PINs, one-time codes or full payment-card credentials by email.</p>
            <h3>4.2 Support response standards</h3>
            <ul>
              <li><strong>Critical:</strong> suspected account compromise, payment fraud or serious security incident — target initial response within 4 support hours.</li>
              <li><strong>High:</strong> payment discrepancy, serious delivery dispute or suspected counterfeit goods — target within 1 business day.</li>
              <li><strong>Normal:</strong> routine order, delivery or refund question — target within 2 business days.</li>
              <li><strong>General:</strong> account settings or general guidance — target within 3 business days.</li>
            </ul>
            <p>The Platform will use these service targets as operational standards and make reasonable efforts to meet them. They are target response times, not guaranteed resolution deadlines. An initial response acknowledges a case; it does not mean the case is resolved. If an investigation is delayed, support will provide a reasonable update where practicable.</p>
            <h3>4.3 Safe support practices</h3>
            <p>Users must never send passwords, one-time codes, card security codes or full payment credentials to support. Support staff must not ask for them. A case reference should be issued where the ticketing system supports it.</p>
          </section>
          <section id="buyer">
            <h2>5. Buyer obligations</h2>
            <p>Buyers must provide accurate account and delivery information, review product details and total charges before checkout, use authorized payment methods, protect login credentials, report suspected account compromise promptly, and provide truthful evidence when raising a complaint. Buyers must not abuse the service or knowingly submit fraudulent orders or false claims.</p>
            <p>These obligations do not require a buyer to waive statutory consumer rights or accept goods that are unlawfully defective, misrepresented or undelivered.</p>
          </section>
          <section id="seller">
            <h2>6. Seller agreement and responsibilities</h2>
            <h3>6.1 Verification and identity</h3>
            <p>Sellers must provide accurate information reasonably required for account setup, identity or business verification, settlement, tax compliance and fraud prevention. Requests for documents must be proportionate, secure and permitted by law.</p>
            <h3>6.2 Listings and product legality</h3>
            <p>Listings must accurately describe the product, condition, price, quantity, variations, warranty, dispatch expectations and material restrictions. Images must represent the goods or be clearly identified as illustrative. Sellers must not offer illegal, stolen, counterfeit, unsafe or otherwise prohibited products, and must hold applicable approvals and rights.</p>
            <h3>6.3 Fulfilment and communication</h3>
            <p>Sellers must maintain accurate stock, fulfill accepted orders within stated handling periods, provide truthful tracking updates, notify buyers of material delays, and cooperate with legitimate after-sales investigations. Sellers must not falsely mark an order as dispatched or delivered, demand undisclosed charges, harass buyers or pressure buyers to bypass Platform protections.</p>
            <h3>6.4 Fees and settlement</h3>
            <p>Vendor access costs GH₵100 monthly or GH₵1,050 yearly through verified Paystack checkout. Newly approved vendors receive a 30-day trial from approval; existing vendors receive a one-time 30-day transition period. Seven-day advance reminders apply to trials and paid subscriptions. There is no grace period after expiry: shops and listings are hidden until renewal is verified. New orders have no per-sale platform commission; historical financial records remain unchanged. Delivery charges and any other amount payable by the buyer must be shown before checkout. Any additional seller fee or paid service must be disclosed before commitment. Sellers remain responsible for their own tax obligations. Payment-provider charges, reversals, refunds and risk-based settlement holds may affect the amount and timing received by the merchant. A provider&apos;s settlement to Kejetia Online Mall is separate from the Platform&apos;s controlled seller-payout process. Seller proceeds ordinarily become eligible after buyer delivery confirmation; where the buyer does not confirm, a 24-hour fallback may apply after the seller records delivery if required tracking evidence is available and no dispute, refund request or other lawful hold exists. A payout is complete only when the provider confirms the transfer.</p>
            <h3>6.5 Responsibility for seller conduct</h3>
            <p>To the extent permitted by law, sellers may be responsible for claims or losses arising from their own breach, unlawful conduct, product misrepresentation, intellectual-property infringement or failure to fulfill an order. This does not make a seller automatically responsible for independent misconduct by the Platform or another party.</p>
          </section>
          <section id="business">
            <h2>7. Business customers and advertisers</h2>
            <p>Businesses purchasing sponsored listings, promotional placements or campaign services must comply with the applicable Advertising Agreement. The agreement should disclose placement, format, campaign dates, fees, taxes, approval criteria, cancellation terms, reporting metrics and prohibited content.</p>
            <p>Advertisers are responsible for the accuracy and authorization of their materials. The Platform may reject or remove unlawful, misleading or infringing advertisements. Unless expressly guaranteed in writing, advertising does not guarantee a particular number of views, clicks, sales or revenue.</p>
          </section>
          <section id="orders">
            <h2>8. Orders, payments and checkout</h2>
            <h3>8.1 Order information</h3>
            <p>Before payment, checkout should clearly show the seller, items, quantity, price, currency, delivery charges, applicable taxes, total payable amount, payment method and material cancellation or returns terms. The Platform should clearly explain when the purchase contract is formed and whether an automated acknowledgement is only confirmation of receipt.</p>
            <h3>8.2 Payment status</h3>
            <p>Pending, initiated or processing payments must not be represented as successful until the relevant provider confirms the transaction. A screenshot, debit alert or customer-supplied receipt is not sufficient proof by itself. The payment method shown at checkout is processed by the relevant provider and is subject to that provider&apos;s terms, eligibility requirements, limits and availability. Kejetia Online Mall does not promise uninterrupted payment-channel availability.</p>
            <h3>8.3 Failed, duplicated or unauthorized charges</h3>
            <p>Support should verify the order and transaction reference, review the provider&apos;s available status, establish whether the payment is pending, successful, failed, refunded or reversed, escalate to the provider when necessary, and explain the next step. The Platform must not promise a refund, reversal or settlement date that the provider has not confirmed. If a provider reports a reversal or dispute, the Platform may request order and fulfilment evidence and may restrict the affected seller proceeds while the matter is reviewed, where permitted by the applicable agreement and law.</p>
            <p>Users must not send money outside the documented checkout flow in response to unofficial requests claiming to be from Kejetia Online Mall.</p>
          </section>
          <section id="delivery">
            <h2>9. Delivery and order tracking</h2>
            <p>Depending on available data, order status may include order placed, payment confirmed, processing, preparing for dispatch, dispatched, in transit, delivery attempted, delivered, delivery issue, cancelled, refund processing or refunded. Not every status is available for every order.</p>
            <p>Where appropriate and lawful, tracking may show a delivery partner&apos;s name, business contact number, vehicle or rider identification, dispatch time, estimated delivery time and delivery notes. Only information reasonably needed for delivery should be exposed.</p>
            <p>The system should distinguish seller-reported updates from courier updates and verified system events. The Platform must not describe tracking as live GPS unless an authorized live-location service is actually operating.</p>
            <p>For a non-delivery, wrong-address, missing-parcel or inaccurate-delivery complaint, support should review order history, delivery records, seller communications, available proof of delivery and proportionate additional evidence. A bare status entry should not automatically defeat a credible complaint.</p>
          </section>
          <section id="refunds">
            <h2>10. Direct-sale complaints and platform-service refunds</h2>
            <p>For ordinary marketplace purchases, the buyer and vendor must discuss cancellation, return, repair, replacement or refund directly and follow their agreement and mandatory law. Kejetia does not collect the sale price and cannot issue or reverse a direct-sale payment. Support may review reports, preserve available platform records and take proportionate action under marketplace rules, but does not guarantee a private-sale remedy. Refunds for fees paid to Kejetia for subscriptions or promotions are separate and follow the relevant platform-service terms.</p>
            <p>Kejetia does not impose a general 48-hour cutoff on direct-sale claims. Reporting promptly can help preserve evidence, but vendors must honour applicable statutory rights and warranty protections, including for later-discovered defects or non-delivery.</p>
            <p>For an approved refund of a platform-service payment, support should state the amount, reason, any required steps and the payment provider handling the refund. Where supported and lawful, a platform-service refund is normally returned through the original payment method. Processing times depend on the provider and receiving bank or mobile-money operator. A refund must not be described as completed until the provider confirms completion. This provider process does not apply to direct buyer–vendor payments.</p>
            <p>A non-refundable platform fee clause cannot override mandatory consumer rights, correction of duplicate or unauthorised platform charges, or a legally required refund. Nothing here creates a Kejetia refund obligation for money paid directly to a vendor.</p>
          </section>
          <section id="complaints">
            <h2>11. Complaints and dispute resolution</h2>
            <h3>11.1 Information to provide</h3>
            <p>Complaints should include the user&apos;s contact details, order or transaction reference, a description of the issue, relevant dates, available receipts, images, messages or tracking records, and the resolution requested. A user should have a way to report a problem even if unable to access the account, subject to reasonable identity checks.</p>
            <h3>11.2 Investigation</h3>
            <p>The support team should acknowledge the case, verify the transaction, identify applicable terms, collect relevant evidence from the parties or providers, assess it impartially, determine any remedy within its authority, explain the decision where appropriate and record the outcome.</p>
            <h3>11.3 Complaint handling targets</h3>
            <ul>
              <li>Acknowledge formal complaints within 2 business days.</li>
              <li>Provide an initial assessment within 5 business days.</li>
              <li>Aim to resolve routine cases within 10 business days.</li>
            </ul>
            <p>The Platform will make reasonable efforts to meet these handling targets. Complex payment, cross-border, delivery, security or legal investigations may take longer. Support will provide a reasonable update when a target cannot be met. These targets do not limit any statutory deadline or remedy.</p>
            <h3>11.4 Escalation and external remedies</h3>
            <p>A user who disagrees with an initial decision may request a review. Where practicable, a different decision-maker should review the case. Serious matters may be escalated to compliance, security, legal or management personnel. Nothing prevents users from contacting a competent regulator, consumer body, data protection authority, payment provider, law enforcement agency or court where legally entitled to do so.</p>
          </section>
          <section id="security">
            <h2>12. Fraud, security and enforcement</h2>
            <p>The Platform may investigate credible reports of fraud, counterfeit goods, stolen products, impersonation, payment manipulation, false proof of payment, false delivery records, refund abuse, review manipulation, harassment, data misuse or unlawful advertising.</p>
            <p>Where reasonably necessary and lawful, the Platform may temporarily restrict a listing, transaction, account or feature while investigating. Measures should be proportionate, evidence-based and subject to appropriate review. Where permitted and safe, affected users should receive notice of the general reason and an appeal route. Details may be withheld when disclosure would compromise security, privacy, an investigation or legal obligations.</p>
            <p>Accounts may be suspended or terminated for material breach, fraud, serious security risk, repeated policy violations or legal requirements. Where appropriate, users should receive the general reason and an opportunity to appeal. Suspension does not automatically extinguish accrued payment, refund or statutory rights.</p>
          </section>
          <section id="privacy">
            <h2>13. Privacy, confidentiality and records</h2>
            <p>Personal information will be handled under the Platform&apos;s Privacy Policy and applicable data protection law, including applicable Ghanaian requirements. Support personnel should access only information needed for the case. Information may be shared with authorized service providers, payment providers, delivery partners, professional advisers or authorities where necessary and legally permitted.</p>
            <p>The Platform should maintain documented retention periods for contracts, orders, payments, support tickets, verification records and security logs. Records should be retained only as long as reasonably necessary for operational, contractual, accounting, legal or dispute-resolution purposes, then securely deleted or anonymized where appropriate. Legal holds and regulatory requirements may require longer retention.</p>
            <p>Suspected unauthorized access or exposure of personal or payment information must be escalated promptly. The Platform will assess its legal notification and remediation duties.</p>
          </section>
          <section id="liability">
            <h2>14. Intellectual property, liability and interruptions</h2>
            <p>Users must own or have permission to use the images, text, logos, documents and advertisements they upload. The Platform may remove content following a credible infringement report, legal requirement or policy breach, with a suitable review process for disputed removals.</p>
            <p>To the extent permitted by law, the Platform may limit liability for indirect or consequential losses caused by events outside its reasonable control. No term excludes liability where exclusion is prohibited by law, including non-excludable statutory consumer rights. Responsibility for third-party sellers, couriers, banks or payment providers depends on the applicable contract, each party&apos;s conduct and relevant law.</p>
            <p>Extraordinary events such as natural disasters, major network failures, government restrictions or payment-provider outages may interrupt services. The Platform will take reasonable steps to mitigate material disruption, but this clause does not excuse obligations that law does not permit it to exclude.</p>
          </section>
          <section id="law">
            <h2>15. Governing law and legal notices</h2>
            <p>This policy is intended to be interpreted under applicable Ghanaian law, subject to mandatory laws that apply to a particular user or transaction. Parties should first try to resolve disputes through support where appropriate. Unresolved disputes may be referred to a competent court or another lawful dispute-resolution process agreed by the parties.</p>
            <p>Nothing in this policy prevents a user from exercising a mandatory right to bring proceedings in a competent forum or use a regulatory complaint mechanism. Arbitration and exclusive-jurisdiction terms should be separately reviewed for enforceability and consumer fairness.</p>
            <p>The Platform will provide its operator identity and any business or legal-notice details required by applicable law through the appropriate legal or business information pages. The support email is intended for ordinary assistance and should not automatically be treated as the only valid address for court documents or statutory notices.</p>
          </section>
          <section id="operations">
            <h2>16. Support records and administration</h2>
            <p>For each formal support case, the Platform should record, where relevant: a unique case number; receipt date; verified account; order or payment reference; priority and category; complaint summary; evidence requested and received; actions taken; decision and reasons; remedy; notification date; appeal status; and final resolution date.</p>
            <p>The Platform will maintain and periodically review the following operational controls:</p>
            <ul>
              <li>Maintain accurate operator identity, registration details and business contact information wherever required by law.</li>
              <li>Publish current support hours, legal-notice contact details and service targets where applicable.</li>
              <li>Align this policy with Terms of Service, Privacy Policy, Seller Agreement, Returns and Refunds Policy, advertising terms and payment terms.</li>
              <li>Ensure checkout displays seller identity, item details, fees and material terms before payment.</li>
              <li>Configure ticket ownership, priority, escalation, refund approval and appeal processes.</li>
              <li>Confirm payment and delivery integrations accurately report status and preserve appropriate audit records.</li>
              <li>Apply role-based access controls and documented data retention and deletion rules.</li>
              <li>Review this policy when applicable laws, services or operating practices materially change.</li>
            </ul>
          </section>
          <section>
            <h2>17. Contact and policy updates</h2>
            <p>For support requests, order issues, seller disputes, payment concerns and refund questions, contact <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> or visit <a href="https://kejetiaonlinemall.com">kejetiaonlinemall.com</a>.</p>
            <p>The Platform may update this policy to reflect legal or operational changes. Material revisions should be communicated appropriately, with an effective date and version history. Where required, users must accept revised terms before using the affected service.</p>
            <p><strong>End of policy.</strong> Effective 28 October 2026.</p>
          </section>
        </article>
        <footer className="legal-footer">
          <div><ShieldCheck size={18} /> Clear terms. Fair support. Safer shopping.</div>
          <Link href="/help"><Headphones size={16} /> Visit Help Centre</Link>
          <Link href="/legal"><Scale size={16} /> Legal Centre</Link>
        </footer>
      </div>
    </main>
  );
}
