import Link from "next/link";
import { ArrowLeft, CircleHelp, Mail, ShieldCheck } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Help and Customer Support",
  description: "Find help and support information for buyers, vendors and businesses using Kejetia Online Mall.",
  alternates: { canonical: new URL("/help", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Help and Customer Support",
    description: "Find help and support information for buyers, vendors and businesses using Kejetia Online Mall.",
    url: new URL("/help", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Help and Customer Support",
    description: "Find help and support information for buyers, vendors and businesses using Kejetia Online Mall.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default function HelpPage() {
  return (
    <main className="app-page">
      <div className="app-shell legal-page">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to shopping</Link>
        <header className="legal-header">
          <span className="section-kicker"><CircleHelp size={15} /> KEJETIA ONLINE MALL · CUSTOMER CARE</span>
          <h1>Help Centre, Customer Support and Complaints Policy</h1>
          <p><strong>KEJETIA ONLINE MALL · Effective 16 December 2026</strong></p>
          <p>Use this Help Centre to find guidance about accounts, buying, selling, payments, delivery, advertising, privacy and complaints. This Policy explains how support requests are handled. It should be read with our Terms and Conditions, Privacy Notice, Returns and Refunds Policy, and Vendor Policies. Nothing here removes rights that cannot lawfully be excluded.</p>
        </header>

        <article className="legal-document">
          <section><h2>1. Purpose and scope</h2><p>Kejetia Online Mall (the “Platform”) provides online marketplace features that help buyers discover products and connect with vendors, businesses and advertisers. This Policy applies to people using the Platform and to enquiries about orders, accounts, listings, payments, delivery, advertising, safety or use of our services.</p><p>Some products and services are supplied by independent vendors. The vendor remains responsible for its listings, product descriptions, stock, fulfilment and vendor-side legal obligations. Kejetia Online Mall may assist with communications, evidence gathering and dispute handling, and remains responsible for obligations imposed directly on the Platform by applicable law.</p></section>

          <section><h2>2. Contacting customer support</h2><p><strong>Email:</strong> <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a></p><p><strong>Website:</strong> <a href="https://kejetiaonlinemall.com">kejetiaonlinemall.com</a></p><p>When contacting us, include your name, the email or phone number associated with your account (where relevant), order or listing reference, a clear description of the issue, and the outcome you are requesting. Attach relevant screenshots, photographs, receipts or delivery records when appropriate. Do not send passwords, one-time codes, mobile-money PINs, full card numbers or card security codes.</p><p>If you cannot access your account, use the support email above. We may ask reasonable questions to verify ownership before discussing personal account or transaction details.</p></section>

          <section><h2>3. Support hours and response targets</h2><p>Support requests are reviewed as soon as reasonably practicable. We aim to acknowledge ordinary enquiries within two business days and provide an initial assessment or next step within five business days after receiving enough information. Complex complaints, payment-provider investigations, public holidays, high request volumes or matters requiring vendor or delivery-partner evidence may take longer.</p><p>These are service targets, not guarantees or extensions of any statutory deadline. If a matter is urgent or time-sensitive, state the deadline clearly in your message. We will provide an update where reasonably practicable if additional investigation is required.</p></section>

          <section><h2>4. Account, sign-in and profile support</h2><ul><li>Use the account and settings pages to review profile details and available preferences.</li><li>If you cannot sign in, use the available account recovery flow. If it fails, contact support from an email address you can access.</li><li>Never share your password or verification code with another user, vendor, advertiser or anyone claiming to be support.</li><li>If you suspect unauthorised access, contact support promptly and change your password from a trusted device. Secure the email account and phone number linked to your profile as well.</li><li>Account changes, recovery or closure may require identity or ownership checks proportionate to the risk.</li></ul><p>Quick links: <Link href="/account">Account</Link> · <Link href="/settings">Settings</Link> · <Link href="/privacy">Privacy information</Link>.</p></section>

          <section><h2>5. Buying, direct transactions and delivery</h2><p>Kejetia is an open marketplace: buyers discover products and contact independent vendors, then negotiate and complete the purchase directly with the vendor. Contacting a vendor is an enquiry, not a platform-managed order or checkout.</p><ul><li>Before paying, confirm the seller’s identity and contact details, product condition and availability, final price, delivery charges, payment method, delivery or collection arrangements, and seller return/warranty terms.</li><li>Pay the vendor directly using a method you trust, and verify receipt through your own bank or mobile-money account. Kejetia does not receive or verify these purchase payments.</li><li>Keep your own messages, receipt, agreed terms and delivery evidence. Do not share a PIN, password, card security code or one-time code.</li><li>If a vendor does not deliver or the product is damaged, defective, incorrect or materially different from what was agreed, contact the vendor promptly to seek a remedy and contact support to report suspected fraud or a platform-policy concern.</li><li>Order history or tracking features may show historical records or limited updates; they do not mean Kejetia processed or guarantees the direct sale.</li></ul><p>Quick links: <Link href="/orders">Historical orders</Link> · <Link href="/legal/returns">Returns and direct-sale remedies guidance</Link>.</p></section>

          <section><h2>6. Returns, cancellations and refunds</h2><p>For ordinary marketplace sales, the buyer and vendor negotiated and transacted directly. Contact the vendor first to request cancellation, return, repair, replacement or refund under the terms agreed and applicable law. Kejetia does not hold the purchase money, issue the vendor’s refund, guarantee a remedy or reverse a direct bank/mobile-money transfer. There is no platform-imposed 48-hour cutoff for statutory rights; vendors must comply with all mandatory consumer protections.</p><p>Kejetia support can receive reports, review platform content and account records, help route a complaint where practicable, and take action under marketplace rules. This assistance is not a promise to adjudicate every sale or reimburse a buyer. Refunds of fees paid to Kejetia for subscriptions or promotions are separate and governed by the relevant service terms.</p><p>If you suspect fraud, an unsafe product, an impersonation or a policy violation, email <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> with relevant details. Never send a PIN or one-time code.</p></section>

          <section><h2>7. Vendor and shop support</h2><p>Vendors should keep shop and contact information accurate, maintain available stock, publish truthful descriptions and images, honour accepted orders, use the Platform&apos;s available order and delivery tools, and respond promptly to buyer complaints. Vendors must comply with applicable consumer, product safety, intellectual property, tax, privacy and advertising requirements.</p><p>Contact support if you need help with vendor onboarding, listing visibility, product edits, inventory, fulfilment, account access or a buyer dispute. Include the shop name, listing or order reference, and screenshots of any error. Support guidance does not guarantee listing approval, sales, ranking, traffic or revenue.</p><p>Quick link: <Link href="/seller">Vendor Centre</Link> · <Link href="/seller-policies">Vendor Policies</Link>.</p></section>

          <section><h2>8. Platform fees and payment security</h2><p>Buyers and vendors negotiate the price and arrange payment directly for ordinary marketplace purchases. Kejetia processes supported platform-service payments, such as vendor subscriptions and paid promotions, through the approved payment flow. Provider terms, availability and processing times apply to those platform payments.</p><ul><li>Keep receipts and transaction references for payments you make to vendors or Kejetia.</li><li>For a direct purchase, verify the payment recipient and receipt independently with your own provider.</li><li>If a payment to Kejetia for a subscription or promotion is pending, avoid repeating payment before checking its status.</li><li>If you see an unauthorised charge, contact your bank or payment provider promptly and notify us with the transaction reference.</li><li>Kejetia will not ask you to disclose your password, mobile-money PIN, one-time code or full card security details by email or chat.</li></ul></section>

          <section><h2>9. Advertising and promotional campaigns</h2><p>Advertisers should provide accurate business, billing, creative and destination information and ensure that their campaigns comply with applicable law and Platform advertising rules. Advertising approval, placement, delivery and performance depend on campaign settings, available inventory, review and applicable policies.</p><p>Contact support with the campaign reference if you need help with campaign setup, creative rejection, placement, billing or a suspected unauthorised campaign. Include dates, the advertised placement and relevant screenshots. Payment for advertising does not guarantee a particular number of views, clicks, conversions or sales unless a written campaign agreement expressly states otherwise.</p><p>Quick link: <Link href="/advertise">Advertise with us</Link>.</p></section>

          <section><h2>10. Safety, scams and prohibited conduct</h2><p>Report suspected scams, counterfeit goods, unsafe products, impersonation, threats, harassment, suspicious payment requests or listings that may violate law or Platform rules. Provide the listing, vendor, order or message reference and a factual explanation. Share only evidence relevant to the report.</p><ul><li>Keep communication and payment records.</li><li>Do not click suspicious links or install software at a stranger&apos;s request.</li><li>Do not move a transaction off-platform to avoid safety or payment controls.</li><li>Do not threaten, harass or publish another person&apos;s private information when reporting a dispute.</li></ul><p>We may review reports, preserve relevant records, restrict content or accounts, request further information, or refer matters to payment providers or competent authorities where appropriate and lawful. We may be unable to disclose confidential details about another user&apos;s account or an ongoing investigation.</p></section>

          <section><h2>11. Privacy and personal information</h2><p>We use information supplied in support requests to respond, verify account ownership, investigate transactions, prevent fraud, improve services and meet legal obligations. Please provide only information reasonably necessary for the issue. Do not send identity documents or sensitive personal information unless requested through an appropriate, verified process.</p><p>Support records may be retained for legitimate operational, security, dispute-resolution and legal purposes in accordance with our <Link href="/privacy">Privacy Notice</Link> and applicable law. Requests relating to personal data may require identity verification and will be handled under the relevant privacy process.</p></section>

          <section><h2>12. Complaints and escalation process</h2><ol><li><strong>First contact:</strong> email support with the issue, relevant references, supporting evidence and the resolution you are seeking.</li><li><strong>Review:</strong> we may review order, listing, payment, delivery and communication records and ask the buyer, vendor or service provider for information.</li><li><strong>Update:</strong> we aim to acknowledge ordinary enquiries within two business days and provide an initial assessment within five business days where practicable.</li><li><strong>Further review:</strong> if you believe important information was missed, reply to the existing email thread, state why you disagree and include any new evidence.</li><li><strong>External options:</strong> you may contact the relevant payment provider, regulator, consumer-protection body, data-protection authority or court where available under applicable law. Contacting us first does not waive or limit those rights.</li></ol><p>We will seek to communicate outcomes clearly and respectfully. Some disputes depend on evidence from third parties or may require more time than the target periods above.</p></section>

          <section><h2>13. Accessibility and language</h2><p>We aim to make support information understandable and accessible. If a page or process creates an accessibility barrier, email support and describe the page, device or assistive technology involved, and the task you are trying to complete. We will consider reasonable ways to assist, subject to technical capability and applicable law.</p></section>

          <section><h2>14. Service interruptions and technical problems</h2><p>If a page, checkout, account feature or order tool fails, try refreshing once, checking your connection and recording the time and exact error message. Avoid sharing passwords or sensitive payment data in screenshots. Contact support with your device/browser details and steps to reproduce the issue.</p><p>We may temporarily suspend features for maintenance, security, legal compliance or incident response. We will seek to restore service as reasonably practicable, but uninterrupted availability is not guaranteed. A technical issue does not remove any rights or obligations that apply under law.</p></section>

          <section><h2>15. Third-party services</h2><p>Payments, delivery, communications, hosting and other functions may depend on independent providers. Their systems, terms and processing times may affect a request. We will assist with relevant investigations where reasonably practicable, but cannot promise to control a third party&apos;s systems or decisions. Any rights against a provider remain subject to the applicable contract and law.</p></section>

          <section><h2>16. Misuse of support</h2><p>We may take proportionate steps to address threats, harassment, repeated abusive messages, knowingly false reports, fraud or misuse of support channels. Such measures will not be used to penalise a person merely for making a genuine complaint, asserting a legal right or reporting a safety concern. Where appropriate, we may direct a person to a single communication channel while continuing to handle legitimate issues.</p></section>

          <section><h2>17. Legal framework and no waiver of rights</h2><p>This Policy is intended to operate consistently with applicable law, including Ghanaian law where applicable and mandatory consumer protections in other jurisdictions served by the Platform. Online marketplace disclosure, electronic transactions, data protection and consumer obligations may apply depending on the transaction and parties involved.</p><p>Nothing in this Policy constitutes legal advice or excludes a right or remedy that cannot lawfully be excluded. If a provision conflicts with mandatory law, the mandatory law prevails to the extent of the conflict. This Policy is the published Help Centre, Customer Support and Complaints Policy of Kejetia Online Mall and is effective 16 December 2026, subject to mandatory rights under applicable law.</p></section>

          <section><h2>18. Changes to this Policy</h2><p>We may revise this Policy as our services, support processes or legal obligations change. The current version will be published on the Platform with its effective or revision date. A change will not retrospectively remove rights that have already accrued or override mandatory legal protections.</p></section>

          <section><h2>19. Frequently asked questions</h2>
            <h3>How do I contact support?</h3><p>Email <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a> with the relevant order, account, listing or campaign reference.</p>
            <h3>How do I request a refund for a marketplace purchase?</h3><p>Contact the vendor directly. Buyers and vendors negotiate and transact outside Kejetia, so Kejetia cannot refund or reverse a payment it did not receive. Mandatory legal rights remain unaffected.</p>
            <h3>What if I paid but received no order confirmation?</h3><p>Check your payment notification and contact support with the transaction reference. Do not repeat payment until the status has been checked where possible.</p>
            <h3>Can support give me a vendor&apos;s private information?</h3><p>We cannot disclose another person&apos;s confidential account information unless authorised or legally required. We can review relevant information to investigate a complaint.</p>
            <h3>Does advertising guarantee sales?</h3><p>No. Campaign outcomes vary and depend on placement, audience, creative, timing and other factors unless a written agreement says otherwise.</p>
            <h3>What if I disagree with a complaint outcome?</h3><p>Reply to your support thread with the reason for disagreement and any additional evidence. You may also use external remedies available under applicable law.</p>
          </section>

          <section><h2>20. Contact details</h2><p><strong>Kejetia Online Mall</strong><br />Website: <a href="https://kejetiaonlinemall.com">kejetiaonlinemall.com</a><br />Customer support: <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a></p><p>For faster handling, use a clear subject such as “Order delivery issue”, “Refund request”, “Vendor account”, “Payment problem” or “Security report”.</p></section>
        </article>

        <footer className="legal-footer">
          <Link className="button button-primary" href="mailto:support@kejetiaonlinemall.com"><Mail size={16} /> Contact support</Link>
          <Link href="/legal/returns">Returns and refunds</Link>
          <Link href="/terms">Terms and conditions</Link>
          <Link href="/privacy"><ShieldCheck size={15} /> Privacy notice</Link>
        </footer>
      </div>
    </main>
  );
}
