import Link from "next/link";
import { ArrowLeft, Building2, FileText, ShieldCheck } from "lucide-react";

const policies = [
  { id: "terms", title: "1. Company Advertising Terms and Conditions", paragraphs: [
    "These terms govern advertising services offered by Kejetia Market Online Shopping Mall (the Platform) to a company, organisation, sole trader or authorised representative (Advertiser). By creating an advertiser profile, submitting a campaign or paying for advertising, the Advertiser agrees to these terms and the policies linked on this page.",
    "The Advertiser must provide accurate identity, company, billing, contact and campaign information and must be authorised to act for the named business. The Platform may request verification before approving or continuing campaigns. Creating an advertiser profile does not automatically approve a campaign or grant seller permissions.",
    "Campaigns are subject to placement availability, creative review, payment confirmation, applicable law and Platform rules. A payment receipt alone does not guarantee publication. The Platform may reject, pause, restrict or remove a campaign that is unlawful, misleading, unsafe, infringing, unpaid, or inconsistent with the agreed placement. Material decisions should be communicated where reasonably practicable.",
    "The Advertiser is responsible for the legality, substantiation, permissions and accuracy of all claims, products, prices, promotions, testimonials, images, video, music, trademarks and destination URLs it submits. The Advertiser must not advertise counterfeit goods, unlawful services, deceptive financial offers, prohibited products, discriminatory content or content that infringes another person's rights.",
    "The Platform may change ad formats, placements, measurement methods or these terms. Material policy changes will be published with a revised version date. Changes do not remove rights that cannot lawfully be waived."
  ]},
  { id: "privacy", title: "2. Advertiser Privacy Policy", paragraphs: [
    "We process advertiser contact details, account identifiers, company information, campaign creatives, billing references, support messages, review decisions and campaign performance data to create accounts, assess applications, deliver advertising, prevent fraud, provide support and meet legal obligations.",
    "Access to advertiser information is limited according to work duties and security controls. We may share necessary information with contracted hosting, analytics, moderation, customer-support and payment providers, or with authorities where legally required. Payment card or wallet credentials should be handled by the relevant payment provider; do not send full card details or passwords to support.",
    "Advertisers must not upload personal data about another person unless they have a lawful basis and appropriate notice or consent. Campaign tracking and cookies must follow the Platform's published cookie controls and applicable law.",
    "Advertisers may request access, correction or deletion of personal information, subject to identity checks, legal retention obligations, unresolved transactions, fraud prevention and other lawful exceptions. Contact Platform support through the official website to make a request. This policy should be read with the general Privacy and Personal Data section in the Legal Centre."
  ]},
  { id: "agreement", title: "3. Company Advertiser Agreement", paragraphs: [
    "The person accepting this agreement confirms they are authorised to bind the company or business identified in the advertiser application. The company remains responsible for the acts of its authorised users and for all campaign content, orders, invoices and payment obligations created through its profile.",
    "An advertiser profile is linked to a user login; it is not a second password or a separate identity credential. The same login may also have a personal buyer profile and, after separate approval, a seller profile. Each profile has distinct permissions and data views. Switching profiles changes the interface context, not the identity or the server-side permission checks.",
    "The Advertiser must keep login credentials private, promptly remove access for former staff, and notify the Platform of suspected account compromise. The Platform may suspend access to protect the account or investigate suspected abuse."
  ]},
  { id: "advertising", title: "4. Advertising and Promotions Policy", paragraphs: [
    "Campaigns must be truthful, clearly identifiable as advertising where required, relevant to the selected placement and suitable for the intended audience. Do not use misleading discounts, false scarcity, fabricated reviews, hidden fees, deceptive buttons, malicious code, unauthorised tracking or landing pages that materially differ from the submitted creative.",
    "The Platform may review text, image, video, destination URL, targeting and business identity before publication and during a campaign. Review may be automated or manual. Advertisers must promptly provide evidence supporting material claims and must not attempt to bypass review by rotating domains, creatives or accounts.",
    "The campaign dashboard may show draft, pending review, approved, scheduled, active, paused, rejected, completed or removed statuses. Publication requires a valid campaign configuration, confirmed payment where applicable, and any required approval. A campaign scheduled for a future start date does not become active early.",
    "The Platform does not guarantee impressions, clicks, sales, ranking, conversion rates or a particular audience response unless a written campaign order expressly states a measurable commitment. Reports are estimates based on available platform data and may be filtered to prevent invalid traffic."
  ]},
  { id: "refunds", title: "5. Advertising Refunds, Cancellations and Billing Disputes", paragraphs: [
    "Campaign prices, duration, placement and any additional charges must be shown before payment. Any tax or government charge applicable to the campaign will be identified separately before checkout. Advertisers should verify the selected company, campaign and dates before authorising payment. Do not pay a person or account outside the Platform's official payment flow.",
    "If payment is duplicated, charged incorrectly, not matched to a campaign, or a campaign cannot be delivered because of a Platform-side error, contact support with the campaign ID and payment reference. We will verify the transaction with the relevant provider and, where appropriate, correct the campaign record, offer a suitable remedy or submit a refund to the original payment method, subject to provider rules and applicable law. A receipt or debit alert alone does not confirm successful payment.",
    "Advertiser-requested cancellations, campaign changes, unused time, rejected creatives and third-party payment fees may have different outcomes depending on whether delivery has begun, the reason for cancellation and applicable law. Paystack states that its original transaction processing fee is not refunded to the merchant when a transaction is refunded or disputed; this does not automatically authorise a deduction from an advertiser's refund. No clause in this policy excludes mandatory statutory refund or consumer rights. A refund is not guaranteed for campaign services already delivered or where the Advertiser supplied unlawful, misleading or infringing material.",
    "Billing disputes should be raised promptly with the campaign ID, invoice or receipt, amount, currency, payment provider and a clear explanation. We may pause a disputed campaign while investigating. Payment providers may reverse transactions or withhold settlement under their rules. Do not submit full payment-card details, passwords, mobile-money PINs or one-time codes in a dispute."
  ]},
  { id: "security", title: "6. Advertiser Account and Campaign Security Policy", paragraphs: [
    "Use a unique, strong password, keep email and phone recovery channels current, and never share one-time verification codes. Where multifactor authentication is available, enable it. Use company-managed devices and promptly revoke former employee access.",
    "The Platform uses role and ownership checks to restrict advertiser applications, campaigns, billing records and reports to authorised users. A profile selector is not an access-control mechanism by itself; every sensitive API request must verify the signed-in identity and company membership on the server.",
    "Do not probe, scrape, exploit or disrupt the Platform; upload malware; manipulate clicks or impressions; use bots; impersonate another advertiser; or access another company's campaign or billing data. Report suspected compromise or unauthorised campaign activity through official support.",
    "We may limit sessions, require re-authentication, preserve relevant security logs and temporarily pause campaigns where necessary to protect accounts, users or the service."
  ]},
  { id: "delivery", title: "7. Advertising Delivery, Placement and Reporting Policy", paragraphs: [
    "A campaign is eligible to run only when the selected placement and creative are supported, required fields are valid, dates are valid, payment is confirmed where required, and moderation conditions are met. The Platform may reject or request changes to content that does not fit the placement.",
    "Placement availability, display frequency, device support and reporting delay may vary. The Platform may make reasonable technical adjustments to maintain service quality, security, accessibility or legal compliance. If a material change prevents the purchased placement from being delivered, support will explain the available remedy.",
    "Campaign metrics are provided for planning and evaluation, not as a guarantee of business results. Invalid traffic may be excluded. Advertisers must not use measurement data to identify individual shoppers or attempt to reverse-engineer confidential Platform systems."
  ]},
  { id: "cookies", title: "8. Cookie Policy and Preferences", paragraphs: [
    "The Platform may use essential cookies or similar technologies for sign-in sessions, security, preferences and core site functionality. Optional analytics or advertising technologies should be used according to the cookie controls displayed on the site and applicable consent requirements.",
    "You can manage available browser and Platform cookie preferences through the cookie settings link. Blocking essential cookies may prevent sign-in, checkout, campaign management or security features from working correctly. The Platform may update the cookie notice when technologies or legal requirements change."
  ]},
  { id: "complaints", title: "9. Advertiser Support, Complaints and Enforcement Policy", paragraphs: [
    "For support, provide the company name, registered account email, campaign ID where applicable, relevant dates and a concise description of the issue. Support may request reasonable evidence to confirm authority over the account. Never include a password, one-time code or full payment-card number.",
    "Complaints about rejected ads, billing, delivery, account access or policy enforcement will be reviewed using the information available. We may request additional details and will communicate an outcome or next step where reasonably practicable. Urgent security reports should identify suspected unauthorised access or live campaign abuse.",
    "Violations may result in creative rejection, required edits, campaign pause or removal, loss of placement, account restrictions or termination, subject to applicable law and any available appeal process. Enforcement may consider severity, repetition, risk to users, intent and cooperation."
  ]}
];

export default function AdvertiserLegalPage() {
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/advertiser/signup"><ArrowLeft size={16}/> Back to company signup</Link>
    <header className="legal-header">
      <span className="section-kicker"><Building2 size={15}/> KEJETIA MARKET ONLINE SHOPPING MALL · ADVERTISER LEGAL</span>
      <h1>Company advertising policies and agreements</h1>
      <p><strong>Policy version: 1 November 2026.</strong> Review each document relevant to your company before creating an advertiser profile. These policies govern advertising access and are separate from buyer and seller marketplace terms.</p>
      <p><ShieldCheck size={16} style={{display:"inline",verticalAlign:"text-bottom"}}/> Published advertiser terms and platform policies of KEJETIA MARKET ONLINE SHOPPING MALL. Effective 1 November 2026. Advertisers must comply with these terms, applicable law, and any campaign-specific conditions presented before payment or publication.</p>
    </header>
    <nav className="legal-index" aria-label="Advertiser policies"><h2>Documents</h2><ol>{policies.map(policy=><li key={policy.id}><a href={`#${policy.id}`}>{policy.title}</a></li>)}</ol></nav>
    <article className="legal-document">{policies.map(policy=><section id={policy.id} key={policy.id}><h2>{policy.title}</h2>{policy.paragraphs.map((paragraph,index)=><p key={index}>{paragraph}</p>)}</section>)}</article>
    <div className="dashboard-card" style={{marginTop:24}}><h2><FileText size={20} style={{display:"inline",verticalAlign:"text-bottom"}}/> Before you accept</h2><p>Read the documents above, then return to signup and confirm acceptance. Your acceptance is stored with the policy version and timestamp.</p><Link className="button button-primary" href="/advertiser/signup">Return to company signup</Link></div>
  </div></main>;
}