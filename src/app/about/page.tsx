import type { Metadata } from "next";
import PublicEditorialPage from "@/components/PublicEditorialPage";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "About Kejetia Online Mall",
  description: "Learn how Kejetia Online Mall helps people discover products from independent vendors and local businesses in Ghana.",
  alternates: { canonical: new URL("/about", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "About Kejetia Online Mall",
    description: "Learn how Kejetia Online Mall helps people discover products from independent vendors and local businesses in Ghana.",
    url: new URL("/about", getPublicSiteUrl()).toString(),
    type: "article",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "About Kejetia Online Mall",
    description: "Learn how Kejetia Online Mall helps people discover products from independent vendors and local businesses in Ghana.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="about" />;
}
