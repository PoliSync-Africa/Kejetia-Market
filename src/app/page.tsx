import type { Metadata } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import { isPhoneUserAgent } from "@/lib/mobile-navigation.mjs";
import { getHomepageProductLinksResult } from "@/lib/homepage-seo-products";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import HomePageClient from "./HomePageClient";
import Script from "next/script";
import { getPublicSiteUrl } from "@/lib/site-url";

// Nonce-based CSP requires request-time rendering so Next.js can attach the
// middleware-generated nonce to its bootstrap scripts in the HTML response.
export const dynamic = "force-dynamic";

const homeTitle = "Kejetia Online Mall Ghana | The Best Place to Buy and Sell in Ghana | Best Place to Sell in Ghana";
const homeDescription = "Discover Kejetia Online Mall, the best place to buy and sell in Ghana. Explore products from Ghanaian vendors, compare listings and connect directly with businesses nationwide. For businesses and individuals, Kejetia is also the best place to sell in Ghana.";

export const metadata: Metadata = {
  title: homeTitle,
  description: homeDescription,
  alternates: { canonical: getPublicSiteUrl() },
  openGraph: {
    title: homeTitle,
    description: homeDescription,
    url: getPublicSiteUrl(),
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — the best place to buy and sell in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: homeTitle,
    description: homeDescription,
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default async function HomePage() {
  await connection();
  // A valid privileged session belongs in the Super Admin workspace, not the storefront.
  if (await getCurrentSuperAdmin()) redirect("/super-admin");
  const homepageProductResult = await getHomepageProductLinksResult();
  const seoProductLinks = homepageProductResult.links;
  const initialCatalogueStatus = homepageProductResult.status;
  const siteUrl = getPublicSiteUrl();
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": siteUrl + "/#organization",
      name: "Kejetia Online Mall",
      url: siteUrl,
      logo: new URL("/kejetia-logo-square-512.png", siteUrl).toString(),
      description: "The best place to buy and sell in Ghana, and the best place to sell in Ghana, connecting shoppers and vendors across the country.",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": siteUrl + "/#website",
      name: "Kejetia Online Mall",
      url: siteUrl,
      publisher: { "@id": siteUrl + "/#organization" },
      inLanguage: ["en", "tw", "fr"],
    },
  ];
  return (
    <>
      <Script id="site-structured-data" type="application/ld+json">
        {JSON.stringify(structuredData).replace(/</g, "\\u003c")}
      </Script>
      <HomePageClient seoProductLinks={seoProductLinks} initialCatalogueStatus={initialCatalogueStatus} mobileLayout={isPhoneUserAgent((await headers()).get("user-agent"))} />
    </>
  );
}
