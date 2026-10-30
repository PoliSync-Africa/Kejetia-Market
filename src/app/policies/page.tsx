import Link from "next/link";

const policyGroups = [
  {
    title: "Platform and customer policies",
    items: [
      { title: "Terms and Conditions", description: "Rules for using Kejetia Market Online Shopping Mall.", href: "/terms" },
      { title: "Privacy Policy", description: "How personal information is collected, used and protected.", href: "/privacy" },
      { title: "Cookie Policy and Preferences", description: "Learn about cookies and manage your preferences.", href: "/cookies" },
      { title: "Returns, Refunds and Cancellations", description: "Read the returns, refund, cancellation and dispute policy.", href: "/legal/returns" },
      { title: "Account and Platform Security", description: "Account protection and platform security requirements.", href: "/legal#security" },
      { title: "Delivery and Order Tracking", description: "Delivery expectations, tracking updates and order status.", href: "/legal#delivery" },
      { title: "Customer Support and Complaints", description: "How to contact support and raise a complaint.", href: "/legal/support-policy" },
    ],
  },
  {
    title: "Seller policies and resources",
    items: [
      { title: "Seller Policies", description: "Requirements and responsibilities for marketplace sellers.", href: "/seller-policies" },
      { title: "Seller Guide", description: "Guidance for setting up and managing a seller shop.", href: "/seller-guide" },
    ],
  },
  {
    title: "Company advertising policies",
    items: [
      { title: "Company Advertiser Agreement", description: "Terms for businesses using the advertising service.", href: "/advertiser-legal#agreement" },
      { title: "Advertising and Promotions Policy", description: "Creative rules, campaign review and publication standards.", href: "/advertiser-legal#advertising" },
      { title: "Advertising Billing, Refunds and Cancellations", description: "Advertising charges, billing disputes and cancellation rules.", href: "/advertiser-legal#refunds" },
      { title: "Advertiser Account and Campaign Security", description: "Security requirements for advertiser accounts and campaigns.", href: "/advertiser-legal#security" },
      { title: "Advertising Delivery and Reporting", description: "Placement, delivery and campaign reporting information.", href: "/advertiser-legal#delivery" },
      { title: "Advertiser Support and Enforcement", description: "Advertiser complaints, support and enforcement processes.", href: "/advertiser-legal#complaints" },
    ],
  },
];

export default function PoliciesPage() {
  return (
    <main className="policies-page">
      <div className="policies-topline"><Link href="/">← Back to shopping</Link><span>Kejetia Market Online Shopping Mall</span></div>
      <header className="policies-hero">
        <p className="policies-eyebrow">HELPFUL INFORMATION</p>
        <h1>Legal &amp; policies</h1>
        <p>Find the terms, policies and guidelines that apply to shoppers, sellers and business advertisers. Select a policy to read the full document.</p>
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
      <footer className="policies-help">Need help understanding a policy? <Link href="/help">Visit the Help Centre</Link>.</footer>

    </main>
  );
}
