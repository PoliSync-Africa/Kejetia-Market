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
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="faq" />;
}
