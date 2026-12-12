import type { Metadata } from "next";
import PublicEditorialPage from "@/components/PublicEditorialPage";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Online Shopping in Ghana: Marketplace Buyer Guide",
  description: "Kejetia Online Mall’s guide to online shopping in Ghana: browse marketplace listings and learn how to check vendors, confirm prices, and arrange delivery or collection.",
  alternates: { canonical: new URL("/shopping-in-ghana", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Online Shopping in Ghana: Marketplace Buyer Guide",
    description: "Kejetia Online Mall’s guide to online shopping in Ghana: browse marketplace listings and learn how to check vendors, confirm prices, and arrange delivery or collection.",
    url: new URL("/shopping-in-ghana", getPublicSiteUrl()).toString(),
    type: "article",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Online Shopping in Ghana: Marketplace Buyer Guide",
    description: "Kejetia Online Mall’s guide to online shopping in Ghana: browse marketplace listings and learn how to check vendors, confirm prices, and arrange delivery or collection.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="shopping-in-ghana" />;
}
