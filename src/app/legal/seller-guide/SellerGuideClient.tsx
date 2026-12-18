"use client";

import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Scale, Headphones } from "lucide-react";

export default function SellerGuidePage() {
  return (
    <main className="app-page">
      <div className="app-shell legal-page">
        <Link className="back-link" href="/legal"><ArrowLeft size={16} /> Back to Legal Centre</Link>
        <header className="legal-header">
          <span className="section-kicker"><FileText size={15} /> KEJETIA ONLINE MALL · VENDOR RESOURCES</span>
          <h1>Official Vendor Guide &amp; Public Safety Standards</h1>
          <p><strong>Version 1.1 · Effective date: 16 December 2026</strong></p>
          <p>This guide explains vendor onboarding, product listings, consumer rights, product safety, fulfilment, refunds, advertising, privacy, fraud prevention and marketplace enforcement. It applies to vendors using Kejetia Online Mall.</p>
          <p><strong>Policy status:</strong> This is the published Vendor Guide and Public Safety Standard of Kejetia Online Mall, effective 16 December 2026. It is binding on vendors using the Platform to the extent permitted by applicable law and must be read with the Platform Terms and Conditions, Vendor Policies, Returns and Refunds Policy, Privacy Policy and any vendor-specific terms.</p>
        </header>
        <nav className="legal-index" aria-label="Vendor guide contents">
          <h2>Contents</h2>
          <ol>
            <li><a href="#purpose">Purpose and legal status</a></li>
            <li><a href="#verification">Vendor eligibility and verification</a></li>
            <li><a href="#law">Vendor responsibilities and applicable law</a></li>
            <li><a href="#listings">Product listing standards</a></li>
            <li><a href="#pricing">Pricing, fees, taxes and payments</a></li>
            <li><a href="#prohibited">Prohibited and restricted products</a></li>
            <li><a href="#safety">Product safety and public protection</a></li>
            <li><a href="#ip">Intellectual property and brand protection</a></li>
            <li><a href="#fulfilment">Order processing and fulfilment</a></li>
            <li><a href="#returns">Returns, refunds and warranties</a></li>
            <li><a href="#privacy">Customer privacy and data protection</a></li>
            <li><a href="#advertising">Advertising, promotions and reviews</a></li>
            <li><a href="#fraud">Fraud prevention and prohibited conduct</a></li>
            <li><a href="#conduct">Vendor communication and conduct</a></li>
            <li><a href="#disputes">Disputes and investigations</a></li>
            <li><a href="#enforcement">Enforcement and consequences</a></li>
            <li><a href="#checklist">Vendor responsibilities checklist</a></li>
            <li><a href="#updates">Policy updates and contact</a></li>
          </ol>
        </nav>
        <article className="legal-document">
          <section id="purpose">
            <h2>1. Purpose and legal status</h2>
            <p>This Vendor Guide establishes the standards vendors must follow when registering, publishing products, accepting orders, collecting payments, communicating with customers, arranging delivery, processing returns and using Kejetia Online Mall services. Its objectives are to protect buyers, vendors, delivery personnel and the public; promote honest commerce; prevent fraud and unsafe products; clarify fulfilment and refund responsibilities; and protect personal information.</p>
            <p>This Guide supplements, and does not replace, the Platform Terms and Conditions, Privacy Policy, Returns and Refunds Policy, Security Policy, Advertising Policy and any vendor-specific agreement. Where applicable law provides a mandatory right or protection that conflicts with this Guide, the law prevails. Nothing here excludes liability or consumer rights that cannot lawfully be excluded.</p>
            <p>By registering as a Vendor, submitting products, accepting an order or continuing to use Vendor services after applicable terms have been presented, a Vendor agrees to comply with the applicable platform terms, subject to valid consent, applicable law and mandatory consumer rights.</p>
          </section>
          <section id="verification">
            <h2>2. Vendor eligibility and verification</h2>
            <h3>2.1 Registration requirements</h3>
            <p>Vendors must provide accurate information requested during registration and verification. Depending on the vendor and applicable requirements, this may include legal name or registered business name, valid email and phone number, business address and country, business registration or tax identification details, identity or beneficial ownership verification, payout details and licences or permits for regulated goods.</p>
            <h3>2.2 Accuracy and account security</h3>
            <p>Keep business details, contact information, ownership, licences and payment details current. Do not use another person&apos;s identity, submit forged documents, misrepresent a business or create accounts to evade restrictions. Protect passwords, OTPs and recovery credentials; restrict account access to authorised staff; and promptly report suspected account compromise.</p>
            <p>Kejetia Online Mall may request additional verification or restrict features where reasonably necessary to address suspected fraud, comply with law or protect users. Verification is not a guarantee of a vendor&apos;s honesty, product quality or future performance.</p>
          </section>
          <section id="law">
            <h2>3. Vendor responsibilities and applicable law</h2>
            <p>Each vendor is responsible for the legality of its business and products in the jurisdictions where it sells, ships or advertises. Relevant obligations may arise under Ghana&apos;s Electronic Transactions Act, 2008 (Act 772), Data Protection Act, 2012 (Act 843), Cybersecurity Act, 2020 (Act 1038) where applicable, tax and customs rules, product safety laws, intellectual property law and mandatory laws in the buyer&apos;s jurisdiction.</p>
            <ul>
              <li>Electronic Transactions Act: <a href="https://www.mint.gov.gh/wp-content/uploads/2017/06/Electronic_Transactions_Act_2008-1.pdf" target="_blank" rel="noreferrer">official reference copy</a>.</li>
              <li>Ghana Data Protection Commission: <a href="https://dpc.gov.gh/" target="_blank" rel="noreferrer">dpc.gov.gh</a>.</li>
              <li>Ghana Cyber Security Authority: <a href="https://www.cybersecurity.gov.gh/" target="_blank" rel="noreferrer">cybersecurity.gov.gh</a>.</li>
            </ul>
            <p>Vendors should obtain their own legal, tax and regulatory advice where necessary. Listing approval does not certify compliance with every legal requirement.</p>
          </section>
          <section id="listings">
            <h2>4. Product listing standards</h2>
            <h3>4.1 Accurate descriptions</h3>
            <p>Every listing must clearly describe the product offered. Include, where relevant, brand, model, features, dimensions, materials, condition, known defects, quantity, availability, warranty, safety warnings, intended use, country of origin where required, delivery options and charges. Do not describe a used, imitation, refurbished or damaged item as new or genuine when that is inaccurate.</p>
            <p>Claims that a product is certified, medically effective, original, environmentally friendly or guaranteed to achieve a result must be accurate and adequately substantiated. Keep stock and availability current; do not knowingly accept payment when you cannot fulfil the order.</p>
            <h3>4.2 Images, video and content</h3>
            <p>Media must accurately represent the product. Do not conceal defects, use copyrighted media without permission, upload private documents or identifiable people without an appropriate legal basis, or include malware or deceptive links. Disclose material differences between representative images and the item supplied.</p>
          </section>
          <section id="pricing">
            <h2>5. Pricing, fees, taxes and payments</h2>
            <p>Before a direct sale is agreed, clearly state the product price, condition, delivery or collection charges, payment method, applicable taxes and material restrictions. Do not introduce undisclosed charges after the buyer commits or fabricate a previous price to create a false discount. For any legacy platform checkout, follow the checkout disclosures shown there.</p>
            <p>Kejetia Online Mall vendor access costs GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately) through verified Paystack checkout. Newly approved vendors receive a 30-day trial beginning when their first listing is approved; existing vendors receive a one-time 30-day transition period. Trials and paid subscriptions receive a seven-day advance renewal reminder. Access ends at expiry with no grace period, and the shop and listings remain hidden until renewal is verified. No per-sale platform commission applies to new orders. Payment processing charges, taxes, advertising fees and other expressly disclosed charges may apply separately; historical order and ledger records remain unchanged.</p>
            <p>For open-marketplace sales, collect payment directly under the agreement with the buyer and verify receipt through your own account or payment provider before handing over the goods. Kejetia Online Mall does not verify direct transfers or provide vendor payouts for those sales. Never request buyer passwords, mobile-money PINs, card security codes or one-time codes. For a legacy platform checkout order, rely on its provider-confirmed status and never fabricate payment or delivery evidence.</p>
            <p>Cooperate with legitimate refund, chargeback and payment investigations. Do not falsify dispatch evidence, intimidate a buyer or retaliate against a customer who raises a genuine dispute.</p>
          </section>
          <section id="prohibited">
            <h2>6. Prohibited and restricted products</h2>
            <p>Vendors must not list or distribute unlawful, counterfeit, stolen, dangerous or platform-prohibited goods. Prohibited categories include illegal drugs and controlled substances; unlawful firearms, ammunition, explosives and prohibited weapons; counterfeit goods and stolen property; illegally traded protected wildlife; terrorist merchandise; unlawful sexual exploitation material; forged documents; products subject to unlawful sanctions or export restrictions; and unsafe, recalled or unlawfully marketed products.</p>
            <p>Restricted categories may include alcohol, tobacco and vaping products, supplements, medicines, medical devices, cosmetics, food, financial services and age-restricted goods. Such items may be listed only where Kejetia Online Mall permits the category and the vendor meets all applicable licensing, labelling, age verification, storage, shipping and regulatory requirements.</p>
            <p>The Platform may remove listings, block transactions or request documents where a product presents legal, safety or fraud risk.</p>
          </section>
          <section id="safety">
            <h2>7. Product safety and public protection</h2>
            <p>Vendors are responsible for ensuring that goods are safe, authentic and suitable for their represented purpose as required by law. Check recall notices and certification requirements; provide genuine warnings and instructions; avoid expired, contaminated, damaged or improperly stored products; and ensure applicable electrical and equipment safety requirements are met.</p>
            <p>Do not remove safety labels or conceal known hazards. Food, cosmetics and health-related goods, where permitted, must meet applicable registration, hygiene, storage, ingredient, expiry-date, labelling and advertising rules. Do not claim that a product cures or prevents disease without lawful authorisation and substantiation.</p>
            <h3>7.1 Recalls and serious incidents</h3>
            <p>If a product is recalled, becomes unsafe or is the subject of a credible safety alert, promptly stop affected sales and notify support@kejetiaonlinemall.com. Cooperate with investigations, buyer notifications, returns, refunds, replacements and legally required reporting. Kejetia Online Mall may temporarily suspend a product or category while assessing a safety concern.</p>
            <p>If there is an immediate threat to life or physical safety, contact the appropriate emergency service or regulator without waiting for a platform response.</p>
          </section>
          <section id="ip">
            <h2>8. Intellectual property and brand protection</h2>
            <p>List only products you are authorised to sell and use only branding, photographs, videos, logos and written content you own or are authorised to use. Do not sell counterfeit branded goods, falsely claim to be an authorised distributor, copy protected content without permission or use another business&apos;s trademark to mislead buyers. Kejetia Online Mall may remove disputed listings and request authenticity, distribution or licensing evidence.</p>
          </section>
          <section id="fulfilment">
            <h2>9. Order processing and fulfilment</h2>
            <p>For a direct sale, confirm stock, product details, final price, payment method and delivery or collection directly with the buyer before committing. Fulfil the agreement you make and do not mislead the buyer or change agreed terms without consent. If a legacy platform checkout order is actually processed, follow its order workflow and payment status before dispatch.</p>
            <p>For a direct sale, confirm the correct product and quantity, inspect for defects, package items securely, include required labels and safety information, and agree a reliable delivery or collection arrangement directly with the buyer. Retain genuine records. For a legacy platform checkout order, follow the delivery workflow shown for that transaction.</p>
            <p>Update tracking accurately. Where required by the delivery workflow, information may include sender or delivery person&apos;s name, contact number, vehicle registration where applicable, dispatch/delivery time and tracking reference. Share only information necessary for delivery and legitimate order administration. Never mark an order delivered before delivery has occurred.</p>
            <p>If delivery is delayed, an address is incorrect or the recipient cannot be reached, notify the buyer through an authorised channel and update the order status. Do not falsely claim delivery or buyer refusal. Follow the applicable redelivery, cancellation, return-to-sender and refund procedure.</p>
          </section>
          <section id="returns">
            <h2>10. Direct-sale returns, refunds, cancellations and warranties</h2>
            <p>Because buyers negotiate and pay vendors directly, each vendor is responsible for handling cancellation, return, refund, repair, replacement and warranty requests for its sales. Publish clear terms before the buyer commits, honour the agreement and comply with mandatory law. A blanket “no refunds” statement must not be used to defeat rights that law requires a vendor to honour. Kejetia does not collect the sale price or operate a platform refund process for these transactions.</p>
            <p>Complaints may concern non-delivery, material misdescription, defective or damaged goods, counterfeit products, missing items, duplicate or unauthorised charges, cancellation or warranty failures. The appropriate remedy depends on the facts, policy and law; a vendor must not reject a valid remedy solely because the product has been opened or the vendor prefers not to accept a return.</p>
            <p>Acknowledge complaints promptly, review your own listing, communications, payment and delivery records, request reasonable evidence where needed, explain the proposed resolution and complete any agreed or legally required refund, replacement, repair or other remedy directly with the buyer. Do not claim a refund is issued unless you have actually initiated or completed it. Kejetia may review platform records or enforce vendor rules but does not reimburse direct-sale purchases.</p>
          </section>
          <section id="privacy">
            <h2>11. Customer privacy and data protection</h2>
            <p>Buyer names, telephone numbers, delivery addresses and order details must be handled responsibly. Use personal information only for legitimate purposes connected with the transaction, delivery, support, fraud prevention or another lawful and disclosed purpose.</p>
            <ul>
              <li>Do not sell, rent or trade buyer information.</li>
              <li>Do not use order details for unrelated marketing without the required legal basis or consent.</li>
              <li>Do not publish customer conversations, receipts, delivery addresses or personal documents.</li>
              <li>Collect only information reasonably necessary and retain it no longer than necessary or legally required.</li>
              <li>Protect records with appropriate access controls and secure storage.</li>
            </ul>
            <p>If personal information is lost, exposed, misdirected or accessed without authorisation, promptly notify Kejetia Online Mall and follow applicable legal reporting requirements. Never ask buyers to send passwords, OTPs, payment PINs or unnecessary identity documents through ordinary chat.</p>
          </section>
          <section id="advertising">
            <h2>12. Advertising, promotions and reviews</h2>
            <p>Promotional claims must be truthful, clear and substantiated. Disclose material limitations, eligibility conditions, expiry dates and other promotion terms before a buyer commits. Do not use fake discounts, invented scarcity, fabricated reviews, undisclosed material endorsements, misleading competitor claims or unauthorised customer images and testimonials.</p>
            <p>Paid advertisements must be labelled or disclosed as required by law and platform rules. Advertisers must have rights to their creative assets and comply with prohibited-product and safety policies. Approval does not guarantee views, impressions, clicks, sales or a particular financial return.</p>
          </section>
          <section id="fraud">
            <h2>13. Fraud prevention and prohibited vendor conduct</h2>
            <p>Vendors must not participate in scams, payment manipulation, account takeover, phishing, identity theft, money laundering or other unlawful conduct. Prohibited conduct includes fake orders, stolen payment instruments, fabricated delivery or refund evidence, review manipulation, collusion to mislead consumers, malicious links, harassment, data misuse and attempts to bypass platform security or enforcement.</p>
            <p>Report suspected fraud or security incidents to support@kejetiaonlinemall.com. Do not retaliate, hack another account or publicly disclose sensitive evidence.</p>
          </section>
          <section id="conduct">
            <h2>14. Vendor communication and professional conduct</h2>
            <p>Communicate respectfully and accurately with buyers and platform staff. Threats, harassment, unlawful discrimination, blackmail and intimidation are prohibited. Do not threaten a customer for contacting a regulator, payment provider, law enforcement agency or consumer protection body. Use authorised platform channels where possible so transaction records remain available for review.</p>
          </section>
          <section id="disputes">
            <h2>15. Disputes and investigations</h2>
            <p>Kejetia Online Mall may review complaints about product quality, payment, delivery, refunds, authenticity, safety, advertising or account activity. Vendors must reasonably cooperate and provide genuine records, which may include order references, invoices, serial numbers, dispatch records, tracking, buyer communications, refund records and relevant licences or safety certificates.</p>
            <p>Do not fabricate, destroy or knowingly alter evidence to mislead an investigation. Proportionate interim safeguards may include hiding a listing, pausing a transaction or restricting account functions where contractually and legally permitted. A platform review does not replace a court, regulator or competent authority. Nothing prevents a party from exercising lawful rights or reporting suspected criminal conduct.</p>
          </section>
          <section id="enforcement">
            <h2>16. Enforcement and consequences</h2>
            <p>Depending on severity, evidence, recurrence and legal requirements, violations may result in guidance or a warning, correction requests, listing removal, transaction cancellation, advertising restrictions, enhanced verification, temporary suspension, termination or referral to a payment provider, regulator or law enforcement agency where appropriate or legally required.</p>
            <p>Serious threats to public safety, credible fraud or clearly prohibited products may require immediate action. Where practicable and appropriate, vendors will be informed of the reason and available review process. Information may be limited where disclosure would compromise security, privacy, an investigation or legal obligations. Vendors must not create replacement accounts to evade enforcement.</p>
          </section>
          <section id="checklist">
            <h2>17. Vendor responsibilities checklist</h2>
            <ul>
              <li>Confirm your business and vendor details are accurate and current.</li>
              <li>Verify you are legally entitled to sell each product and that it is permitted by law and platform policy.</li>
              <li>Ensure descriptions, images, prices, stock and condition are accurate.</li>
              <li>Provide required safety information, warnings, licences and certificates.</li>
              <li>Disclose delivery charges, delivery estimates, returns, refunds and warranty terms.</li>
              <li>Use only media and intellectual property you are authorised to use.</li>
              <li>Confirm payment status before dispatch and provide truthful tracking.</li>
              <li>Protect buyer information and respond professionally to complaints.</li>
              <li>Cooperate with legitimate safety, payment, refund and fraud investigations.</li>
            </ul>
          </section>
          <section id="updates">
            <h2>18. Policy updates and contact</h2>
            <p>Kejetia Online Mall may update this Guide to address changes in law, features, safety risks or operations. Material changes should be communicated through appropriate platform notices. Where renewed consent is required, it will be obtained as required by law. Retain the applicable version, effective date and vendor-specific contractual terms for reference.</p>
            <p>Nothing in this Guide guarantees that the Platform will detect every violation, prevent every fraud or independently certify every vendor or product.</p>
            <p><strong>Kejetia Online Mall vendor Support:</strong> <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a><br />Website: <a href="https://kejetiaonlinemall.com">kejetiaonlinemall.com</a></p>
            <p>Include the relevant order number, listing URL or reference and a concise description when reporting a concern. Avoid sending unnecessary sensitive personal information. For immediate danger, contact the appropriate emergency service.</p>
            <p><strong>End of vendor Guide. Effective 28 October 2026. Version 1.0.</strong></p>
            <p><strong>Kejetia Online Mall Vendor Support:</strong> <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a><br />Website: <a href="https://kejetiaonlinemall.com">kejetiaonlinemall.com</a></p>
            <p>Include the relevant order number, listing URL or reference and a concise description when reporting a concern. Avoid sending unnecessary sensitive personal information. For immediate danger, contact the appropriate emergency service.</p>
            <p><strong>End of Vendor Guide. Effective 28 October 2026. Version 1.0.</strong></p>
          </section>
        </article>
        <footer className="legal-footer">
          <div><ShieldCheck size={18} /> Safer selling. Clear terms. Trusted shopping.</div>
          <Link href="/legal/support-policy"><Headphones size={16} /> Customer Support Policy</Link>
          <Link href="/legal"><Scale size={16} /> Legal Centre</Link>
        </footer>
      </div>
    </main>
  );
}
