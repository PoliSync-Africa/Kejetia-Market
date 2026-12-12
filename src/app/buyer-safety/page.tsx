import type { Metadata } from "next";
import PublicEditorialPage from "@/components/PublicEditorialPage";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Buyer Safety Guide",
  description: "Practical checks for confirming listings, vendors, payment and delivery before buying directly from marketplace vendors in Ghana.",
  alternates: { canonical: new URL("/buyer-safety", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Buyer Safety Guide",
    description: "Practical checks for confirming listings, vendors, payment and delivery before buying directly from marketplace vendors in Ghana.",
    url: new URL("/buyer-safety", getPublicSiteUrl()).toString(),
    type: "article",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Buyer Safety Guide",
    description: "Practical checks for confirming listings, verifying vendors and arranging safer direct purchases on Kejetia Online Mall.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="buyer-safety" />;
}
