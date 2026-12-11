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
  },
};

export default function Page() {
  return <PublicEditorialPage pageKey="contact" />;
}
