import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ProductsStorefront from "./ProductsStorefront";
import { getHomepageProductLinksResult } from "@/lib/homepage-seo-products";

export const metadata: Metadata = {
  title: "Shop Products Online in Ghana | Kejetia Online Mall",
  description: "Discover products from approved vendors across Ghana on Kejetia Online Mall. Search listings and contact vendors directly.",
  alternates: { canonical: new URL("/products", getPublicSiteUrl()).toString() },
  openGraph: {
    title: "Shop Products Online in Ghana | Kejetia Online Mall",
    description: "Discover products from approved vendors across Ghana on Kejetia Online Mall. Search listings and contact vendors directly.",
    url: new URL("/products", getPublicSiteUrl()).toString() ,
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Shop Products Online in Ghana | Kejetia Online Mall",
    description: "Discover products from approved vendors across Ghana on Kejetia Online Mall. Search listings and contact vendors directly.",
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },

};

export default async function ProductsPage() {
  // Render genuine, eligible product links into the initial HTML so crawlers do not
  // have to wait for the client-side catalogue request to discover product URLs.
  const productResult = await getHomepageProductLinksResult();
  return <ProductsStorefront seoProductLinks={productResult.links} initialCatalogueStatus={productResult.status} />;
}
