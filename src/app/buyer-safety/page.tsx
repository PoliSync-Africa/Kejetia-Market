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
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="buyer-safety" />;
}
