import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./CookiesClient";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Learn how Kejetia Online Mall uses cookies and similar technologies.",
  alternates: { canonical: new URL("/cookies", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Cookie Policy",
    description: "Learn how Kejetia Online Mall uses cookies and similar technologies.",
    url: new URL("/cookies", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cookie Policy",
    description: "Learn how Kejetia Online Mall uses cookies and similar technologies.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default function Page() {
  return <ClientPage />;
}
