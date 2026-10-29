import Link from "next/link";

const policyGroups = [
  {
    title: "Platform and customer policies",
    items: [
      { title: "Terms and Conditions", description: "Rules for using Kejetia Market Online Shopping Mall.", href: "/terms" },
      { title: "Privacy Policy", description: "How personal information is collected, used and protected.", href: "/privacy" },
      { title: "Cookie Policy and Preferences", description: "Learn about cookies and manage your preferences.", href: "/cookies" },
      { title: "Returns, Refunds and Cancellations", description: "Guidance on returns, refunds and order cancellations.", href: "/returns" },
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
      { title: "Company Advertiser Agreement", description: "Terms for businesses using the advertising service.", href: "/advertiser-legal#advertiser-agreement" },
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
      <style jsx>{`
        .policies-page{max-width:1000px;margin:0 auto;padding:22px 22px 70px;color:#202d24}
        .policies-topline{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:5px 0 22px;border-bottom:1px solid #e8e5dc;font-size:12px;color:#72776f}
        .policies-topline a{color:#b9500b;text-decoration:none;font-weight:650}
        .policies-hero{padding:38px 0 24px;max-width:720px}
        .policies-eyebrow{font-size:10px;letter-spacing:.14em;font-weight:750;color:#c75b12;margin:0 0 10px}
        .policies-hero h1{font-size:clamp(32px,5vw,48px);letter-spacing:-.045em;line-height:1.05;margin:0 0 12px}
        .policies-hero>p:last-child{font-size:14px;line-height:1.7;color:#70766d;margin:0}
        .policies-groups{display:grid;gap:25px}
        .policies-group h2{font-size:16px;margin:0 0 10px}
        .policies-list{border:1px solid #e8e4da;border-radius:14px;background:#fff;overflow:hidden}
        .policy-item{display:flex;align-items:center;gap:15px;justify-content:space-between;padding:15px 17px;text-decoration:none;color:inherit;border-bottom:1px solid #eeece5;transition:background .15s}
        .policy-item:last-child{border-bottom:0}
        .policy-item:hover,.policy-item:focus-visible{background:#fff5eb;outline:none}
        .policy-copy{display:flex;flex-direction:column;gap:4px;min-width:0}
        .policy-copy strong{font-size:13px;font-weight:700}
        .policy-copy small{font-size:11px;line-height:1.5;color:#747970}
        .policy-arrow{font-size:17px;color:#bd570f;flex:0 0 auto}
        .policies-help{margin-top:26px;font-size:12px;color:#73776f}
        .policies-help a{color:#b9500b;font-weight:700}
        @media(max-width:600px){.policies-page{padding:15px 15px 85px}.policies-topline{font-size:10px}.policies-hero{padding-top:29px}.policies-hero>p:last-child{font-size:12px}.policies-group h2{font-size:14px}.policy-item{padding:13px 12px}.policy-copy strong{font-size:12px}.policy-copy small{font-size:10px}}
      `}</style>
    </main>
  );
}
