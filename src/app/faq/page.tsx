import Link from "next/link";
import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

const siteUrl = getPublicSiteUrl();
const pageTitle = "Frequently Asked Questions";
const pageDescription = "Clear answers about buying, vendor registration, listings, subscriptions, payments, promotions and account access on Kejetia Online Mall.";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: new URL("/faq", siteUrl).toString() },
  openGraph: {
    title: pageTitle,
    description: pageDescription,
    url: new URL("/faq", siteUrl).toString(),
    siteName: "Kejetia Online Mall",
    type: "article",
    images: [{ url: new URL("/og-image.png", siteUrl).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: pageDescription,
    images: [new URL("/og-image.png", siteUrl).toString()],
  },
};

const faqs = [
  { category: "Buying and contacting vendors", items: [
    { question: "How do I find a product?", answer: "Use the search bar or browse marketplace categories. Review the listing description, photos, price and vendor information, then contact the vendor to confirm the item is available and the details are current." },
    { question: "How do I contact a vendor?", answer: "Open the product listing or vendor profile and use the contact options shown, such as Call, WhatsApp or Message. Agree on the final price, payment method, and delivery or collection arrangements directly with the vendor." },
    { question: "Are prices and product availability guaranteed?", answer: "No. Prices, stock and listing details can change. Confirm the current price, condition and availability with the vendor before paying." },
    { question: "Does Kejetia collect payment for ordinary marketplace purchases?", answer: "No. For ordinary open-marketplace sales, buyers and vendors arrange payment and fulfilment directly. Kejetia does not collect those direct-sale proceeds or promise recovery of money paid directly to a vendor." },
    { question: "How should I arrange delivery or collection?", answer: "Confirm the delivery or collection method, destination, timing, any additional charges and who is responsible for each step directly with the vendor before paying. Do not assume delivery is included in the listed price or available in every location." },
    { question: "What should I check before sending mobile money?", answer: "Confirm the agreed product, amount and recipient. Check the recipient name and number in your payment app before authorising the transfer, and keep your receipt and messages. Never disclose your mobile-money PIN or one-time code." },
    { question: "What if an item is unavailable or a vendor does not respond?", answer: "Do not pay until the vendor confirms availability and the agreed terms. If you have a platform or listing concern, contact support@kejetiaonlinemall.com and include the listing link and relevant details." },
    { question: "Can Kejetia guarantee a vendor, product or direct transaction?", answer: "Marketplace listings help buyers discover products and contact independent vendors; they are not a guarantee of product authenticity, quality, stock or transaction outcome. Check details and agree on terms before paying. Report suspected misuse to support." },
    { question: "How do I report suspected fraud or a misleading listing?", answer: "Pause the transaction, keep relevant messages and payment records, and email support@kejetiaonlinemall.com with the listing link and a factual description. Never share your password, mobile-money PIN, card security code or one-time code." }
  ]},
  { category: "Accounts and registration", items: [
    { question: "How do I create an account?", answer: "Complete the registration form and verify your email address when prompted. Phone OTP verification is not required for ordinary account registration. Phone OTP is reserved for password recovery and birthday wishes." },
    { question: "How do I start selling on Kejetia?", answer: "Create one Kejetia account and use it to post personal listings without setting up a shop. Also, shop setup is optional and can be completed later from the selling workspace using the same account. Ordinary account registration requires you to be at least 18, verify your email address and accept the applicable policies. Optional shop onboarding has its own 21+ age requirement and eligibility checks; these do not block ordinary personal listings. Ghana Card identity verification is optional, but Company accounts must still provide the applicable company registration document. Phone OTP verification is not required for ordinary account registration. New listings are reviewed separately and remain hidden until approved." },
    { question: "Are product listings approved automatically too?", answer: "Vendor registration and product listing review are separate steps. Completing registration does not make a product listing public: new listings remain pending moderation and are not shown publicly until approved. Check your account for the current registration and listing status." },
    { question: "Do I need to submit a Ghana Card to register as a vendor?", answer: "No. Ghana Card number, card images and passport-size photo are optional during signup and should not block submission. You can request identity verification later from the Vendor Centre. Company accounts must still provide the applicable company registration document; a verified identity badge requires the relevant review to be completed." },
    { question: "What if I cannot sign in or recover my password?", answer: "Use the password-recovery option and follow the verification instructions shown. Phone OTP may be used for password recovery. If the process still fails, contact support@kejetiaonlinemall.com and describe the step and error; never send support your password or OTP." },
    { question: "How do I update my phone or WhatsApp contact?", answer: "Use the profile or vendor settings available in your account and follow any verification instructions displayed for the change. Keep contact details current. If you cannot update them or have lost access, contact support for guidance." },
    { question: "How do I protect my account?", answer: "Use a unique password, secure your email account, sign out on shared devices and avoid unfamiliar sign-in links. Never share passwords, PINs or verification codes. Contact support promptly if you suspect unauthorised access." }
  ]},
  { category: "Vendor subscriptions and listings", items: [
    { question: "How much does a vendor subscription cost?", answer: "The introductory monthly price is GH₵40 for each of the first three paid months, charged one month at a time. After that, the standard price is GH₵85 per month or GH₵960 per year. Check the plan and price displayed in your vendor account before paying." },
    { question: "When does the 30-day vendor trial begin?", answer: "For a newly approved vendor, the 30-day trial begins when the vendor's first product listing is approved. Existing vendors may be covered by a separate one-time transition period shown in the applicable subscription terms." },
    { question: "How do subscriptions renew?", answer: "Monthly plans are renewed manually unless an eligible card subscription has auto-renew enabled. Annual plans are billed yearly. Review the plan, amount and renewal date in your vendor account before making a payment." },
    { question: "What happens when my trial or subscription expires?", answer: "A seven-day advance reminder is scheduled before trial or paid subscription expiry. There is no grace period after expiry: the shop and listings are hidden until a renewal is verified. Check your account for the current status and renewal options." },
    { question: "How do I edit or remove a listing?", answer: "Sign in and open the vendor area where listings are managed. Select the listing and use the available edit or remove controls. If an action is unavailable or fails, contact support with the listing link and the error." },
    { question: "Why is my product listing not visible?", answer: "New listings remain hidden while pending review. Check the listing status and any notices in your vendor account. If a listing is approved but still not visible, contact support with its link and status." },
    { question: "What makes a good product listing?", answer: "Use an accurate title, current price, clear genuine photos, a useful description, condition and relevant specifications. Disclose defects and avoid misleading claims. List only products you are authorised to sell." },
    { question: "Can vendors register from any region in Ghana?", answer: "Vendor registration supports Ghana's 16 regions. Choose the correct region and location in the registration form. If your location is missing or the form prevents you from proceeding, contact support." }
  ]},
  { category: "Promotions, safety and help", items: [
    { question: "How do I promote a listing or advertise a business?", answer: "Use the promotion or advertising options available in the relevant account. Review eligibility, placement, duration, campaign dates and price before confirming. Platform advertising payments are separate from direct buyer-vendor payments." },
    { question: "Why is my promotion or advertisement not visible?", answer: "Check the campaign status, schedule, listing eligibility and any review notices. If it should be active but is not appearing, contact support with the campaign or listing reference. Avoid third parties claiming they can activate campaigns unofficially." },
    { question: "What if I need help with a direct-payment or refund dispute?", answer: "Keep receipts and messages and contact the vendor to discuss the direct transaction. Kejetia cannot reverse a payment it did not process. You can report suspected fraud or a platform-related concern to support@kejetiaonlinemall.com; applicable legal rights are not removed." },
    { question: "Can I use Kejetia AI in Twi or French?", answer: "The Kejetia AI Support page offers English, Asante Twi and French response-language options. Choose your preferred language on that page. Some platform content and vendor listings may still be written in another language." },
    { question: "Why can’t I upload a product photo?", answer: "Check your connection, file type and image size, then try again with a clear image. If it still fails, note the error and contact support with your device/browser details and listing reference. Do not send passwords or verification codes." },
    { question: "How do I contact Kejetia support?", answer: "Email support@kejetiaonlinemall.com with a short description of the issue and the relevant public page, listing or campaign link. Do not include passwords, one-time codes, mobile-money PINs or full payment-card security details." }
  ]}
];

export default function FrequentlyAskedQuestionsPage() {
  return (
    <main className="container" style={{ maxWidth: 960, margin: "0 auto", padding: "32px 20px 64px" }}>
      <nav aria-label="Breadcrumb" style={{ marginBottom: 20 }}><Link href="/">Home</Link> / Frequently Asked Questions</nav>
      <header style={{ marginBottom: 30 }}>
        <p style={{ color: "#F36F21", fontWeight: 700, letterSpacing: ".06em", fontSize: 12 }}>KEJETIA ONLINE MALL · FAQ</p>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3rem)", lineHeight: 1.12, margin: "8px 0 14px" }}>Frequently Asked Questions</h1>
        <p style={{ fontSize: 17, lineHeight: 1.7, maxWidth: 780 }}>{pageDescription} This is a standalone reference page; you can browse these answers without opening the Support page.</p>
      </header>
      <div style={{ display: "grid", gap: 28 }}>
        {faqs.map((group) => (
          <section key={group.category} aria-label={group.category} style={{ borderTop: "1px solid #e5e5e5", paddingTop: 18 }}>
            <h2 style={{ fontSize: 22, margin: "0 0 8px" }}>{group.category}</h2>
            <div>
              {group.items.map((item) => (
                <details key={item.question} style={{ borderTop: "1px solid #eee", padding: "13px 0" }}>
                  <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 600, lineHeight: 1.5, color: "#292929" }}>{item.question}</summary>
                  <p style={{ margin: "9px 0 0", fontSize: 14, lineHeight: 1.75, color: "#4b4b4b" }}>{item.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
      <footer style={{ marginTop: 36, borderTop: "1px solid #e5e5e5", paddingTop: 20 }}>
        <p>Need assistance beyond these answers? Visit the <Link href="/support/ai" style={{ color: "#b84a0c" }}>Kejetia AI Support</Link> page or email <a href="mailto:support@kejetiaonlinemall.com" style={{ color: "#b84a0c" }}>support@kejetiaonlinemall.com</a>.</p>
        <p><Link href="/seller-guide" style={{ color: "#b84a0c" }}>Vendor guide</Link> · <Link href="/seller-policies" style={{ color: "#b84a0c" }}>Vendor policies</Link> · <Link href="/buyer-safety" style={{ color: "#b84a0c" }}>Buyer safety</Link> · <Link href="/terms" style={{ color: "#b84a0c" }}>Terms</Link></p>
      </footer>
    </main>
  );
}
