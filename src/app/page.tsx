import type { Metadata } from "next";
import { connection } from "next/server";
import { getHomepageProductLinks } from "@/lib/homepage-seo-products";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import HomePageClient from "./HomePageClient";
import Script from "next/script";
import { getPublicSiteUrl } from "@/lib/site-url";

// Nonce-based CSP requires request-time rendering so Next.js can attach the
// middleware-generated nonce to its bootstrap scripts in the HTML response.
export const dynamic = "force-dynamic";

const homeTitle = "Shop Products & Local Vendors in Ghana";
const homeDescription = "Discover products from Ghanaian vendors and local businesses on Kejetia Online Mall. Browse marketplace listings, compare details and contact sellers directly.";

export const metadata: Metadata = {
  title: homeTitle,
  description: homeDescription,
  alternates: { canonical: getPublicSiteUrl() },
  openGraph: {
    title: "Kejetia Online Mall | " + homeTitle,
    description: homeDescription,
    url: getPublicSiteUrl(),
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kejetia Online Mall | " + homeTitle,
    description: homeDescription,
    images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
  },
};

export default async function HomePage() {
  await connection();
  // A valid privileged session belongs in the Super Admin workspace, not the storefront.
  if (await getCurrentSuperAdmin()) redirect("/super-admin");
  const seoProductLinks = await getHomepageProductLinks();
  const siteUrl = getPublicSiteUrl();
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": siteUrl + "/#organization",
      name: "Kejetia Online Mall",
      url: siteUrl,
      logo: new URL("/kejetia-logo-square-512.png", siteUrl).toString(),
      description: "A Ghana-focused online marketplace for discovering products from independent vendors, local stores, and businesses.",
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
      <HomePageClient seoProductLinks={seoProductLinks} />
    </>
  );
}
