"use client";

import Link from "next/link";
import { ArrowLeft, ClipboardCheck, PackageCheck, RotateCcw, ShieldCheck } from "lucide-react";

export default function RefundPolicyPage() {
  return (
    <main className="app-page">
      <div className="app-shell legal-page">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to Kejetia Market</Link>
        <header className="legal-header">
          <span className="section-kicker"><ShieldCheck size={15} /> KEJETIA MARKET ONLINE SHOPPING MALL</span>
          <h1>Refund, Return and Cancellation Policy</h1>
          <p><strong>Effective date: 27 October 2026</strong></p>
          <p>This policy explains how buyers can request a cancellation, return, replacement or refund for purchases made through Kejetia Market Online Shopping Mall. It applies alongside the seller's clearly disclosed product terms and applicable consumer-protection law. If this policy conflicts with a mandatory legal right, the legal right prevails.</p>
          <p><strong>Marketplace role:</strong> Products are generally sold and fulfilled by independent sellers. Kejetia Market helps buyers and sellers manage orders and disputes; the seller remains responsible for product accuracy, quality and fulfilment unless checkout states otherwise.</p>
        </header>

        <article className="legal-document">
          <section>
            <h2><ClipboardCheck size={18} /> 1. When you may request a return or refund</h2>
            <p>You may contact us to request a remedy if an order is not delivered, arrives damaged or defective, differs materially from its listing, is missing items, or was cancelled after payment. A remedy may be a replacement, repair where appropriate, partial refund or full refund depending on the circumstances, evidence, seller response, payment status and applicable law.</p>
            <p>Change-of-mind returns are subject to the seller's return terms displayed before purchase, product condition and applicable law. Sellers must not use a “no returns” or “no refunds” statement to remove rights that cannot lawfully be excluded.</p>
          </section>

          <section>
            <h2><PackageCheck size={18} /> 2. Report a problem promptly</h2>
            <ul>
              <li><strong>Damaged, defective, wrong or incomplete order:</strong> contact support as soon as reasonably possible after delivery, preferably within 48 hours, and provide clear photos where appropriate.</li>
              <li><strong>Item not delivered:</strong> contact support after the estimated delivery window has passed or as soon as tracking indicates a delivery problem.</li>
              <li><strong>Change of mind:</strong> check the seller's return window and conditions shown on the product page or at checkout before sending the item back.</li>
            </ul>
            <p>The timeframes above help us investigate efficiently and do not limit any mandatory rights or remedies available under applicable law.</p>
          </section>

          <section>
            <h2>3. How to request a return or refund</h2>
            <ol>
              <li>Open your order details and use the available support or dispute option. If it is unavailable, use the platform's Help or Contact Support page.</li>
              <li>Provide your order number, the reason for the request, the outcome you prefer and relevant evidence such as photos or tracking details.</li>
              <li>Keep the item, packaging, labels and accessories while the request is reviewed. Do not return an item until return instructions and destination are confirmed.</li>
              <li>Respond to reasonable requests for information. Never send your password, one-time verification code or full payment-card details.</li>
            </ol>
          </section>

          <section>
            <h2>4. Return conditions</h2>
            <p>Where a return is approved, the item should generally be returned in the condition required by the applicable remedy, with included accessories and packaging where reasonably available. Do not use, alter, repair or dispose of a disputed item unless necessary for safety or authorised by support. We may review evidence from the buyer, seller, carrier and payment provider before deciding a dispute.</p>
            <p>Some products, including personalised, perishable, hygiene-sensitive or digital goods, may be subject to lawful exclusions or special conditions. Any applicable restriction must be disclosed before purchase and cannot override mandatory consumer rights.</p>
          </section>

          <section>
            <h2>5. Cancellations before dispatch</h2>
            <p>You may request cancellation before dispatch. Cancellation is not guaranteed once the seller has prepared or dispatched the order. If cancellation is accepted after payment, a refund due will be initiated through the original payment method where practicable. If an order cannot be fulfilled, the buyer should be notified and any refund due processed.</p>
          </section>

          <section>
            <h2>6. Refund method and timing</h2>
            <p>Approved refunds are normally sent to the original payment method where supported. The payment provider, bank or mobile-money operator controls how quickly the funds appear after the refund is submitted. We will not promise a processing time we cannot control. If the refund has not appeared after the provider's stated timeframe, contact support with the order and payment references.</p>
            <p>Any deduction or non-refundable fee must have been clearly disclosed and be permitted by applicable law. No deduction will be applied where it would unlawfully reduce the buyer's entitlement.</p>
          </section>

          <section>
            <h2>7. Delivery charges and return shipping</h2>
            <p>Responsibility for return shipping and delivery charges depends on the reason for return, the seller's disclosed terms and applicable law. Where the item is wrong, defective, damaged or materially misdescribed, the buyer should contact support before paying return costs so the appropriate arrangement can be assessed. Do not assume a return shipping cost will be reimbursed unless confirmed or required by law.</p>
          </section>

          <section>
            <h2>8. Advertising and digital services</h2>
            <p>Paid advertising or promotional services have separate placement, duration and cancellation terms shown before payment. If a campaign fails to start because of a platform-side error, contact support for investigation and an appropriate remedy. A campaign that has already delivered its agreed service is not automatically refundable, except where the campaign terms or applicable law provide otherwise.</p>
          </section>

          <section>
            <h2>9. Fraud prevention and fair use</h2>
            <p>We may request reasonable evidence and investigate suspected abuse, false claims or duplicate reimbursement requests. Do not submit false evidence or claim non-delivery for an item received. A good-faith request will not be rejected solely because a seller disagrees; decisions should be based on the available evidence, applicable policy and law.</p>
          </section>

          <section>
            <h2>10. Contact and complaints</h2>
            <p>Start with the order's support or dispute option, or visit the <Link href="/help">Help Centre</Link>. Include your order number and a safe way to contact you. Do not publish sensitive personal or payment information. If you disagree with an outcome, ask support for a review and provide any additional evidence.</p>
            <p>This policy is a general platform policy and should be reviewed by qualified Ghanaian counsel before being relied on as a final legal document. Nothing here limits rights that cannot lawfully be excluded.</p>
          </section>

          <div className="settings-footer">
            <Link href="/legal#refunds" className="button button-soft">View all platform policies</Link>
            <Link href="/help" className="button button-primary">Contact support</Link>
          </div>
        </article>
      </div>
    </main>
  );
}
