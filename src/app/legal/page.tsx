import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./LegalPageClient";

export const metadata: Metadata = {
  title: "Terms, Agreements and Platform Policies",
  description: "Read Kejetia Online Mall terms, buyer and vendor agreements, privacy, security, advertising and platform policies.",
  alternates: { canonical: new URL("/legal", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Terms, Agreements and Platform Policies",
    description: "Read Kejetia Online Mall terms, buyer and vendor agreements, privacy, security, advertising and platform policies.",
    url: new URL("/legal", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms, Agreements and Platform Policies",
    description: "Read Kejetia Online Mall terms, buyer and vendor agreements, privacy, security, advertising and platform policies.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default function Page() {
  return <ClientPage />;
}
