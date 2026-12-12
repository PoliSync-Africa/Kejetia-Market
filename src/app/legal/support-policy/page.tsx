import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./SupportPolicyClient";

export const metadata: Metadata = {
  title: "Legal Contracts and Customer Support Policy",
  description: "Review Kejetia Online Mall legal contracts, support procedures and customer assistance policy.",
  alternates: { canonical: new URL("/legal/support-policy", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Legal Contracts and Customer Support Policy",
    description: "Review Kejetia Online Mall legal contracts, support procedures and customer assistance policy.",
    url: new URL("/legal/support-policy", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Legal Contracts and Customer Support Policy",
    description: "Review Kejetia Online Mall legal contracts, support procedures and customer assistance policy.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default function Page() {
  return <ClientPage />;
}
