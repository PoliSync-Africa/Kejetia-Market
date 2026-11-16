import Link from "next/link";

const policyGroups = [
  {
    title: "Platform and buyer policies",
    items: [
      { title: "Terms and Conditions", description: "Platform rules, accounts, orders, payments, prohibited conduct and dispute routes.", href: "/terms" },
      { title: "Privacy Policy", description: "Personal information, sharing, retention, security and privacy rights.", href: "/privacy" },
      { title: "Cookie Policy and Preferences", description: "Essential browser storage and optional analytics or advertising choices.", href: "/cookies" },
      { title: "Returns, Refunds, Cancellations and Disputes", description: "Eligible claims, request process, returns, refunds and review.", href: "/legal/returns" },
      { title: "Delivery, Order Tracking and Support", description: "Order updates, complaint handling and customer support standards.", href: "/legal/support-policy#delivery" },
      { title: "Account Security and Platform Enforcement", description: "Account protection, reports, investigations and enforcement reviews.", href: "/legal/support-policy#security" },
    ],
  },
  {
    title: "Seller policies and resources",
    items: [
      { title: "Seller Policies", description: "Seller eligibility, listings, pricing, fulfilment, buyer data and payouts.", href: "/seller-policies" },
      { title: "Official Seller Guide and Safety Standards", description: "Practical seller onboarding, product safety and fulfilment guidance.", href: "/legal/seller-guide" },
    ],
  },
  {
    title: "Company advertising policies",
    items: [
      { title: "Advertiser Agreement and Policies", description: "Advertiser eligibility, campaign terms, account responsibilities and enforcement.", href: "/advertiser-legal#agreement" },
      { title: "Advertising and Promotions Standards", description: "Creative approval, prohibited claims, disclosures and campaign moderation.", href: "/advertiser-legal#advertising" },
      { title: "Advertising Billing, Cancellations and Refunds", description: "Campaign charges, delivery-related adjustments and billing disputes.", href: "/advertiser-legal#refunds" },
      { title: "Campaign Delivery and Reporting", description: "Placement, delivery status, reporting limitations and support.", href: "/advertiser-legal#delivery" },
    ],
  },
];

export default function PoliciesPage() {
  return (
    <main className="policies-page">
      <div className="policies-topline"><Link href="/">← Back to shopping</Link><span>Kejetia Market Online Shopping Mall</span></div>
      <header className="policies-hero">
        <p className="policies-eyebrow">POLICY CENTRE · EFFECTIVE 1 NOVEMBER 2026</p>
        <h1>Legal &amp; Policies</h1>
        <p>Official policy collection of KEJETIA MARKET ONLINE SHOPPING MALL. Effective date: 1 November 2026. These policies govern shopping, selling, advertising, privacy, payments, delivery and support. Choose the document relevant to your activity.</p>
        <p>These policies must be read together with the applicable checkout, seller or advertiser terms. Where mandatory law grants a right or protection, these policies do not remove it.</p>
      </header>
      <div className="policies-groups">
        {policyGroups.map((group) => (
          <section className="policies-group" key={group.title}>
            <h2>{group.title}</h2>
            <div className="policies-list">
              {group.items.map((item) => (
                <Link className="policy-item" href={item.href} key={item.title}>
                  <span className="policy-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
                  <span className="policy-arrow" aria-hidden="true">↗</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
      <footer className="policies-help">Questions or a complaint? <Link href="/help">Visit the Help Centre</Link> or email <a href="mailto:support@kejetiaonlinemall.com">support@kejetiaonlinemall.com</a>. Never email passwords, PINs or one-time codes.</footer>
    </main>
  );
}
