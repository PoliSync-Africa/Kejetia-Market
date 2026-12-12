import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./AdvertiseClient";

export const metadata: Metadata = {
  title: "Advertise on Kejetia Online Mall",
  description: "Explore advertising and promotion options for businesses on Kejetia Online Mall in Ghana.",
  alternates: { canonical: new URL("/advertise", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Advertise on Kejetia Online Mall",
    description: "Explore advertising and promotion options for businesses on Kejetia Online Mall in Ghana.",
    url: new URL("/advertise", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Advertise on Kejetia Online Mall",
    description: "Explore advertising and promotion options for businesses on Kejetia Online Mall in Ghana.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default function Page() {
  return <ClientPage />;
}
