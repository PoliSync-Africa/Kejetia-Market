import Link from "next/link";

type Section = { heading: string; paragraphs?: string[]; bullets?: string[] };
type EditorialContent = { eyebrow: string; title: string; intro: string; sections: Section[] };

const content: Record<string, EditorialContent> = {
  about: {
    eyebrow: "ABOUT KEJETIA ONLINE MALL",
    title: "Discover products from Ghanaian marketplace vendors",
    intro: "Kejetia Online Mall is a Ghana-focused online marketplace designed to help people discover product listings from independent vendors, local stores and businesses.",
    sections: [
      { heading: "How the marketplace works", paragraphs: ["Browse public listings and open a product page to review the information provided. For ordinary open-marketplace listings, buyers contact vendors directly to confirm availability, final price, payment, collection or delivery before agreeing to buy.", "A listing is not a guarantee that stock remains available. Vendor claims, product condition and transaction terms should be checked with the vendor before payment."] },
      { heading: "Our role", paragraphs: ["Kejetia provides marketplace discovery, listing, vendor subscription, contact, moderation and account services. For direct sales, buyers and vendors arrange payment and fulfilment themselves; Kejetia does not collect those direct-sale proceeds or promise recovery of money paid directly to a vendor."] },
      { heading: "Explore and get help", paragraphs: ["Browse the marketplace, read our buyer-safety guidance and contact support if you need help using the platform."], bullets: ["Browse current listings from the homepage.", "Read the buyer safety guide before paying a vendor.", "Contact support at support@kejetiaonlinemall.com for platform-related questions."] },
    ],
  },
  contact: {
    eyebrow: "CONTACT AND SUPPORT",
    title: "Contact Kejetia Online Mall",
    intro: "For help using Kejetia Online Mall, questions about platform policies or to report a concern, contact our support team by email.",
    sections: [
      { heading: "Customer support", paragraphs: ["Email: support@kejetiaonlinemall.com", "Include a short description of the issue and the relevant public page or listing link. Do not send passwords, one-time verification codes, mobile-money PINs or full payment-card security details."] },
      { heading: "Questions about a product", paragraphs: ["For ordinary open-marketplace listings, contact the vendor directly using the contact details provided on the listing or vendor profile. Confirm the current price, availability, condition, payment method and delivery or collection arrangements before paying."] },
      { heading: "Safety and complaints", paragraphs: ["If a listing appears misleading or unsafe, report it to support and include the listing URL and a clear description of the concern. Keep receipts and relevant communications for your records."] },
    ],
  },
  "buyer-safety": {
    eyebrow: "BUYER SAFETY",
    title: "Shop more safely on Kejetia Online Mall",
    intro: "A few practical checks can help you make informed decisions when contacting an independent vendor and arranging a direct purchase.",
    sections: [
      { heading: "Before you pay", bullets: ["Read the listing carefully and ask the vendor to confirm the exact item, condition, size or model and current availability.", "Agree on the final price, delivery or collection, any extra charges, payment method and return or warranty terms before sending money.", "Check that the recipient and payment details match the vendor you intended to contact. Keep your receipt and messages.", "For higher-value items, consider inspecting the item in person or using a safe, mutually agreed collection arrangement where practical."] },
      { heading: "Protect your accounts and money", bullets: ["Never share your password, one-time code, mobile-money PIN or card security code with a vendor or anyone claiming to be support.", "Do not rely only on a screenshot or payment notification sent by another person; check your own payment account for confirmation.", "Be cautious of pressure to pay immediately, unusual payment requests or offers that seem too good to be true.", "Do not assume a marketplace listing is an endorsement, a guarantee of authenticity or proof that stock is still available."] },
      { heading: "If something goes wrong", paragraphs: ["For direct sales, contact the vendor promptly and keep a record of your communications. Kejetia cannot reverse a direct payment it did not process. Report suspected fraud or a policy concern to support@kejetiaonlinemall.com. Any transaction actually processed through a separate platform payment flow is subject to the terms shown for that transaction."] },
    ],
  },
  faq: {
    eyebrow: "FREQUENTLY ASKED QUESTIONS",
    title: "Frequently asked questions",
    intro: "Quick answers about discovering products, contacting vendors and using Kejetia Online Mall.",
    sections: [
      { heading: "How do I buy a product?", paragraphs: ["Open a listing and contact the vendor. Confirm availability, condition, the final price, payment method and delivery or collection directly before agreeing to buy."] },
      { heading: "Does Kejetia handle direct-sale payments?", paragraphs: ["No. For ordinary open-marketplace sales, buyers and vendors arrange payment and fulfilment directly. Kejetia does not collect those direct-sale proceeds or promise recovery of money paid directly to a vendor."] },
      { heading: "Are product prices and availability guaranteed?", paragraphs: ["No. Listings may change and stock may sell out. Confirm the current price and availability with the vendor before paying."] },
      { heading: "How can I sell on Kejetia?", paragraphs: ["Start with the vendor registration page and review the vendor guide and vendor policies. Registration and listings are subject to the platform's eligibility, verification and approval requirements."], bullets: ["Vendor registration", "Vendor guide", "Vendor policies"] },
      { heading: "How much does a vendor subscription cost?", paragraphs: ["The published vendor policy states GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately), with a 30-day trial that starts when a vendor's first listing is approved and no grace period after expiry. Check the current vendor policy and payment flow before subscribing."] },
      { heading: "How do I contact support?", paragraphs: ["Email support@kejetiaonlinemall.com for platform-related questions or to report a concern. Do not include passwords, one-time codes or mobile-money PINs."] },
    ],
  },
  "shopping-in-ghana": {
    eyebrow: "GHANA SHOPPING GUIDE",
    title: "A practical guide to shopping with marketplace vendors in Ghana",
    intro: "Use this checklist when discovering products online and arranging a purchase directly with a vendor in Ghana. It is general guidance, not a promise of delivery coverage or a guarantee about any listing.",
    sections: [
      { heading: "Finding an online marketplace in Ghana", paragraphs: ["People searching for online shopping in Ghana, an online mall in Ghana, a Ghana online marketplace or an online store for local products can use Kejetia Online Mall to discover current public listings from independent vendors and businesses. Browse live categories and product pages rather than relying on unsupported keyword claims.", "Shoppers searching from Accra, Kumasi or elsewhere in Ghana should confirm each vendor’s location, current availability, price, delivery or collection options directly. The marketplace does not guarantee that every listing serves every location, and a listing is not an endorsement of a vendor or product."] },
      { heading: "Check the listing", bullets: ["Read the description, photos, specifications, condition and any stated warranty carefully.", "Ask for current availability and a recent confirmation of the exact item if anything is unclear.", "Compare the full price, including any delivery or collection charges the vendor may quote."] },
      { heading: "Agree on delivery or collection", paragraphs: ["Confirm the destination, delivery or collection method, expected timing, any delivery fee and who is responsible for each step. Do not assume every vendor delivers to every region or district; ask the vendor directly."] },
      { heading: "Choose and verify payment", paragraphs: ["Agree on the payment method before paying. Verify the recipient, keep your receipt and check your own account for payment confirmation. Never disclose a mobile-money PIN, password or one-time code."] },
      { heading: "Keep records and know your options", paragraphs: ["Save the listing link and keep messages and payment records. Ask the vendor about returns, warranty and remedies before completing a direct sale. If you suspect a scam or misleading listing, contact support@kejetiaonlinemall.com."] },
      { heading: "Browse categories", paragraphs: ["Explore the marketplace to see the categories and current listings available today. Category pages are intended to show eligible public listings rather than invented or sample products."] },
    ],
  },
};

export default function PublicEditorialPage({ pageKey }: { pageKey: keyof typeof content }) {
  const page = content[pageKey];
  if (!page) return null;
  return (
    <main className="container" style={{ maxWidth: 900, margin: "0 auto", padding: "32px 20px 64px" }}>
      <nav aria-label="Breadcrumb" style={{ marginBottom: 20 }}><Link href="/">Home</Link> / {page.title}</nav>
      <header style={{ marginBottom: 32 }}>
        <p style={{ color: "#f05a00", fontWeight: 700, letterSpacing: ".06em", fontSize: 12 }}>{page.eyebrow}</p>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3rem)", lineHeight: 1.12, margin: "8px 0 14px" }}>{page.title}</h1>
        <p style={{ fontSize: 17, lineHeight: 1.7, maxWidth: 780 }}>{page.intro}</p>
      </header>
      <div style={{ display: "grid", gap: 24 }}>
        {page.sections.map((section) => (
          <section key={section.heading} style={{ borderTop: "1px solid #e5e5e5", paddingTop: 20 }}>
            <h2 style={{ fontSize: 21, margin: "0 0 12px" }}>{section.heading}</h2>
            {section.paragraphs?.map((paragraph) => <p key={paragraph} style={{ lineHeight: 1.75, margin: "0 0 12px" }}>{paragraph}</p>)}
            {section.bullets && <ul style={{ paddingLeft: 24, lineHeight: 1.8 }}>{section.bullets.map((item) => {
              if (item === "Vendor registration") return <li key={item}><Link href="/seller/onboarding" style={{ color: "#f05a00" }}>Vendor registration</Link></li>;
              if (item === "Vendor guide") return <li key={item}><Link href="/seller-guide" style={{ color: "#f05a00" }}>Vendor guide</Link></li>;
              if (item === "Vendor policies") return <li key={item}><Link href="/seller-policies" style={{ color: "#f05a00" }}>Vendor policies</Link></li>;
              return <li key={item}>{item}</li>;
            })}</ul>}
          </section>
        ))}
      </div>
      <footer style={{ marginTop: 36, borderTop: "1px solid #e5e5e5", paddingTop: 20 }}>
        <p>Useful links: <Link href="/help" style={{ color: "#f05a00" }}>Help centre</Link> · <Link href="/terms" style={{ color: "#f05a00" }}>Terms</Link> · <Link href="/policies" style={{ color: "#f05a00" }}>Policies</Link> · <Link href="/#products" style={{ color: "#f05a00" }}>Browse marketplace</Link></p>
      </footer>
    </main>
  );
}
