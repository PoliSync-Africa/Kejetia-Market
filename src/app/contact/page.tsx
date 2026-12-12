import type { Metadata } from "next";
import PublicEditorialPage from "@/components/PublicEditorialPage";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Contact Kejetia Online Mall",
  description: "Contact Kejetia Online Mall support for platform help, policy questions and marketplace concerns.",
  alternates: { canonical: new URL("/contact", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Contact Kejetia Online Mall",
    description: "Contact Kejetia Online Mall support for platform help, policy questions and marketplace concerns.",
    url: new URL("/contact", getPublicSiteUrl()).toString(),
    type: "article",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact Kejetia Online Mall",
    description: "Contact Kejetia Online Mall support for platform help, policy questions and marketplace concerns.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="contact" />;
}
