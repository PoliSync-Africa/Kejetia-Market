import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./SellerGuideClient";

export const metadata: Metadata = {
  title: "Official Vendor Guide & Safety Standards",
  description: "Read the Kejetia Online Mall vendor guide, listing standards, seller responsibilities and public marketplace safety requirements.",
  alternates: { canonical: new URL("/legal/seller-guide", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Official Vendor Guide & Safety Standards",
    description: "Read the Kejetia Online Mall vendor guide, listing standards, seller responsibilities and public marketplace safety requirements.",
    url: new URL("/legal/seller-guide", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Official Vendor Guide & Safety Standards",
    description: "Read the Kejetia Online Mall vendor guide, listing standards, seller responsibilities and public marketplace safety requirements.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default function Page() {
  return <ClientPage />;
}
