import type { Metadata } from "next";
import PublicEditorialPage from "@/components/PublicEditorialPage";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: "Answers about buying, vendor contact, subscriptions, listing availability and support on Kejetia Online Mall.",
  alternates: { canonical: new URL("/faq", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Frequently Asked Questions",
    description: "Answers about buying, vendor contact, subscriptions, listing availability and support on Kejetia Online Mall.",
    url: new URL("/faq", getPublicSiteUrl()).toString(),
    type: "article",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Frequently Asked Questions",
    description: "Answers about buying, vendor contact, subscriptions, promotions and using Kejetia Online Mall in Ghana.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="faq" />;
}
