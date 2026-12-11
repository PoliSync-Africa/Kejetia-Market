import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./workspace-menu-security.css";
import "./footer-fixes.css";
import "./ad-strip.css";
import "./pro-storefront.css";
import "./carousel-pagination-dots.css";
import "./platform-typography.css";
import "./kejetia-brand-lockup.css";
import "./premium-interface-polish.css";
import "./carousel-arrow-visibility.css";
import "./platform-design-system.css";
import "./back-to-top.css";
import "./premium-auth-square-header.css";
import "./storefront-stability-fixes.css";
import "./compact-storefront-header.css";
import PwaRegister from "@/components/PwaRegister";
import PwaInstallPrompt from "@/components/PwaInstallPrompt";
import PwaPushNotifications from "@/components/PwaPushNotifications";
import SupportButton from "@/components/SupportButton";
import BackToTopButton from "@/components/BackToTopButton";
import RouteAwareWorkspaceUi from "@/components/RouteAwareWorkspaceUi";
import AppLockGuard from "@/components/AppLockGuard";
import MarketplaceAnalyticsTracker from "@/components/MarketplaceAnalyticsTracker";
import MetaPixelTracker from "@/components/MetaPixelTracker";
import { getPublicSiteUrl } from "@/lib/site-url";

// Middleware assigns a fresh CSP nonce to every HTML response. These shared
// Client Components appear on every route, so Next.js must render each route
// at request time to attach the matching nonce to its bootstrap scripts. Keep
// this config in the Server Component layout; config exports in client pages
// are ignored by Next.js.
export const dynamic = "force-dynamic";

// Brand files in /public are trimmed, centred and resized copies of the exact
// retained source artwork in /public/kejetia-market-horizontal-source.JPG. The original
// file is never edited, recoloured or redrawn.
const siteUrl = getPublicSiteUrl();
const shareImage = "/og-image.png";

// Stable, factual entity markup helps search engines disambiguate the brand.
// Keep claims limited to information already visible on the public site.
const siteStructuredData = [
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

export const metadata: Metadata = {
  title: {
    default: "Kejetia Online Mall | Discover more. Shop with confidence.",
    template: "%s | Kejetia Online Mall"
  },
  description: "Discover products from independent vendors, local stores and trusted brands on Kejetia Online Mall.",
  applicationName: "Kejetia Online Mall",
  icons: {
    icon: [
      { url: "/kejetia-logo-square-512.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    shortcut: [{ url: "/kejetia-logo-square-512.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  manifest: "/manifest.webmanifest",
  metadataBase: new URL(siteUrl),
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "Kejetia Online Mall",
    description: "Kejetia Online Mall — shop products and discover retailers, wholesalers, suppliers and manufacturers.",
    type: "website",
    url: siteUrl,
    siteName: "Kejetia Online Mall",
    images: [
      {
        url: shareImage,
        width: 1200,
        height: 630,
        alt: "Kejetia Online Mall official logo"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Kejetia Online Mall",
    description: "Discover products from independent vendors, local stores and trusted brands.",
    images: [
      {
        url: shareImage,
        width: 1200,
        height: 630,
        alt: "Kejetia Online Mall official logo"
      }
    ]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FF5A00"
};

export default function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props;
  return (
    <html lang="en">
      <head>
        <link rel="ard" href="/.well-known/ard.json" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(siteStructuredData).replace(/</g, "\\u003c"),
          }}
        />
        {/* Use the system font stack to avoid a render-blocking third-party font stylesheet. */}
      </head>
      <body><PwaRegister /><PwaInstallPrompt /><PwaPushNotifications /><RouteAwareWorkspaceUi /><AppLockGuard /><MarketplaceAnalyticsTracker /><MetaPixelTracker />{children}<SupportButton /><BackToTopButton /></body>
    </html>
  );
}
