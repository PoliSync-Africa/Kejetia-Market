import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function TermsPage() {
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker">LEGAL · TERMS</span><h1>Terms & conditions</h1><p>Rules for using the Kejetia Market Online Shopping Mall marketplace.</p></header>
    <section className="settings-card legal-document">
      <p><strong>Draft for review.</strong> These terms are a starting point and must be reviewed by qualified Ghanaian counsel and adapted to the actual company, payment, delivery, returns and dispute processes before being treated as binding terms.</p>
      <h2>1. About the marketplace</h2><p>Kejetia Market Online Shopping Mall provides an online platform where eligible buyers can discover products and sellers can offer products. Unless a listing or checkout expressly states otherwise, third-party sellers are responsible for the accuracy, legality, quality and fulfilment of their listings.</p>
      <h2>2. Accounts and security</h2><p>You must provide accurate information, keep your sign-in credentials confidential and promptly report suspected unauthorized access. You are responsible for activity carried out through your account, except where applicable law provides otherwise. We may restrict accounts to protect users, investigate suspected abuse or comply with legal obligations.</p>
      <h2>3. Buyers and orders</h2><p>Product descriptions, availability, delivery estimates and final charges should be reviewed before checkout. An order is not considered paid until the configured payment provider confirms payment. Order cancellation, returns, refunds and consumer rights are subject to the published policy and applicable law.</p>
      <h2>4. Sellers and listings</h2><p>Sellers must be authorized to sell listed goods, provide truthful descriptions and prices, maintain accurate stock, fulfil accepted orders and comply with applicable consumer, tax, product-safety and intellectual-property requirements. Prohibited, counterfeit, stolen or unlawful goods may be removed and accounts may be suspended.</p>
      <h2>5. Fees and payments</h2><p>Any seller fees, advertising charges, platform fees, delivery charges and applicable taxes must be disclosed before the relevant transaction is confirmed. Payment processing is subject to the selected provider&apos;s terms. Do not treat a payment screenshot as confirmation of successful payment.</p>
      <h2>6. Delivery and disputes</h2><p>Delivery status and tracking information should be accurate. Buyers and sellers should use the order record and official support channel to resolve missing, damaged or late deliveries. Nothing in these terms removes rights that cannot lawfully be excluded.</p>
      <h2>7. Acceptable use and intellectual property</h2><p>Do not misuse the service, interfere with security, scrape or harvest personal data without authorization, upload malicious content or infringe others&apos; rights. Users grant only the permissions necessary for the platform to display and operate content they submit.</p>
      <h2>8. Suspension and availability</h2><p>We may maintain, change or temporarily suspend features for security, operational or legal reasons. We will not exclude liabilities where exclusion is prohibited by law.</p>
      <h2>9. Privacy and legal compliance</h2><p>Personal information should be handled according to the Privacy Policy and applicable data-protection law. Users may contact support to raise a complaint or request information about their account.</p>
      <h2>10. Governing law and updates</h2><p>These terms should identify the operating legal entity, effective date, governing law, dispute forum and official notice address before publication. Updated terms should be dated and communicated where required.</p>
      <div className="settings-footer"><Link href="/privacy" className="button button-soft">Privacy policy</Link><Link href="/settings" className="button button-primary">Settings</Link></div>
    </section>
  </main>;
}
