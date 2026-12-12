import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck, Store, Megaphone } from "lucide-react";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";


export const metadata: Metadata = {
  title: "Marketplace Policies",
  description: "Read Kejetia Online Mall policies for marketplace use, buyer safety and vendor responsibilities.",
  alternates: { canonical: new URL("/policies", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Marketplace Policies",
    description: "Read Kejetia Online Mall policies for marketplace use, buyer safety and vendor responsibilities.",
    url: new URL("/policies", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Marketplace Policies",
    description: "Read Kejetia Online Mall policies for marketplace use, buyer safety and vendor responsibilities.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};


const documents = [
  { number: "01", title: "Terms of Use & Marketplace Rules", description: "Accounts, buyer–vendor contact, subscriptions, returns, disputes and platform conduct.", href: "/terms", icon: FileText },
  { number: "02", title: "Privacy & Cookie Policy", description: "Personal information, sharing, retention, security and browser-storage choices.", href: "/privacy", icon: ShieldCheck },
  { number: "03", title: "Vendor Policies", description: "Vendor eligibility, subscriptions, listing approval, direct sales and buyer data.", href: "/seller-policies", icon: Store },
  { number: "04", title: "Business Advertising & Promotions Terms", description: "Campaign approval, content rules, billing, refunds and advertiser responsibilities.", href: "/advertiser-legal", icon: Megaphone },
];

export default function PoliciesPage() {
  return (
    <main className="policies-page">
      <div className="policies-topline"><Link href="/"><ArrowLeft size={15} /> Back to shopping</Link><span>Kejetia Online Mall</span></div>
      <header className="policies-hero">
        <p className="policies-eyebrow">LEGAL CENTRE · EFFECTIVE 1 NOVEMBER 2026</p>
        <h1>Legal &amp; Policies</h1>
        <p>Four concise documents cover the main rules for using Kejetia Online Mall. Each is designed to be read in about one page, with orange section headings and links to relevant controls.</p>
        <p>These summaries do not waive mandatory legal rights. Where a transaction-specific agreement or applicable law requires additional terms, those requirements continue to apply.</p>
      </header>
      <div className="policies-groups" style={{ gridTemplateColumns: "1fr", gap: 10 }}>
        {documents.map((doc) => {
          const Icon = doc.icon;
          return <Link className="policy-item" href={doc.href} key={doc.number} style={{ padding: "14px 16px", alignItems: "center" }}>
            <span style={{ color: "#f05a00", fontWeight: 700, fontSize: 12, width: 28, flex: "0 0 auto" }}>{doc.number}</span>
            <Icon size={18} color="#f05a00" style={{ flex: "0 0 auto" }} />
            <span className="policy-copy"><strong style={{ color: "#f05a00", fontSize: 14 }}>{doc.title}</strong><small style={{ fontSize: 11, lineHeight: 1.45 }}>{doc.description}</small></span>
            <span className="policy-arrow" aria-hidden="true">↗</span>
          </Link>;
        })}
      </div>
      <p style={{ fontSize: 12, marginTop: 14 }}>Read the <Link href="/legal/seller-guide" style={{ color: "#f05a00", textDecoration: "underline" }}>Official Vendor Guide and Safety Standards</Link> for practical guidance on account security, listing standards and safe buyer contact.</p>
      <nav aria-label="Vendor resources" style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 14 }}><Link href="/seller-policies" style={{ color: "#f05a00", textDecoration: "underline" }}>Vendor Policies</Link><Link href="/legal/seller-guide" style={{ color: "#f05a00", textDecoration: "underline" }}>Official Vendor Guide and Safety Standards</Link></nav>
      <p style={{ fontSize: 11, color: "#626b75", marginTop: 14 }}>Cookie controls remain available separately: <Link href="/cookies" style={{ color: "#f05a00", textDecoration: "underline" }}>manage cookie preferences</Link>. For assistance, visit the <Link href="/help" style={{ color: "#f05a00", textDecoration: "underline" }}>Help Centre</Link> or email <a href="mailto:support@kejetiaonlinemall.com" style={{ color: "#f05a00", textDecoration: "underline" }}>support@kejetiaonlinemall.com</a>.</p>
    </main>
  );
}
