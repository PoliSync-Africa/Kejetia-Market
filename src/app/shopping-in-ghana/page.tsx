import type { Metadata } from "next";
import PublicEditorialPage from "@/components/PublicEditorialPage";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Shopping in Ghana: Marketplace Buyer Guide",
  description: "A practical Ghana shopping guide for checking product listings, agreeing delivery and verifying payment with independent vendors.",
  alternates: { canonical: new URL("/shopping-in-ghana", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Shopping in Ghana: Marketplace Buyer Guide",
    description: "A practical Ghana shopping guide for checking product listings, agreeing delivery and verifying payment with independent vendors.",
    url: new URL("/shopping-in-ghana", getPublicSiteUrl()).toString(),
    type: "article",
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="shopping-in-ghana" />;
}
