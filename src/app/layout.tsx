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
import "./storefront-header-control-refinement.css";
import "./square-header-rails.css";
import "./workspace-menu-groups.css";
import "./storefront-body-redesign.css";
import "./auth-admin-redesign.css";
import "./mobile/mobile.css";
import "./mobile-storefront.css";
import "./kejetia-updates-20261220.css";
import "./platform-visual-sharpness.css";
import "./approved-brand-orange.css";
import PwaRegister from "@/components/PwaRegister";
import PwaInstallPrompt from "@/components/PwaInstallPrompt";
import PwaPushNotifications from "@/components/PwaPushNotifications";
import CookieConsentBanner from "@/components/CookieConsentBanner";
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

export const metadata: Metadata = {
  title: {
    default: "Kejetia Online Mall Ghana | The Best Place to Buy and Sell in Ghana | Best Place to Sell in Ghana",
    template: "%s | Kejetia Online Mall"
  },
  description: "Discover Kejetia Online Mall, the best place to buy and sell in Ghana. Explore products from Ghanaian vendors, compare listings and connect directly with businesses nationwide. For businesses and individuals, Kejetia is also the best place to sell in Ghana.",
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
  openGraph: {
    title: "Kejetia Online Mall Ghana | The Best Place to Buy and Sell in Ghana | Best Place to Sell in Ghana",
    description: "Discover Kejetia Online Mall, the best place to buy and sell in Ghana. Explore products from Ghanaian vendors, compare listings and connect directly with businesses nationwide. For businesses and individuals, Kejetia is also the best place to sell in Ghana.",
    type: "website",
    url: siteUrl,
    siteName: "Kejetia Online Mall",
    images: [
      {
        url: shareImage,
        width: 1200,
        height: 630,
        alt: "Kejetia Online Mall — the best place to buy and sell, and the best place to sell in Ghana"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Kejetia Online Mall Ghana | The Best Place to Buy and Sell in Ghana | Best Place to Sell in Ghana",
    description: "Discover Kejetia Online Mall, the best place to buy and sell in Ghana. Explore products from Ghanaian vendors, compare listings and connect directly with businesses nationwide. For businesses and individuals, Kejetia is also the best place to sell in Ghana.",
    images: [
      {
        url: shareImage,
        width: 1200,
        height: 630,
        alt: "Kejetia Online Mall — the best place to buy and sell, and the best place to sell in Ghana"
      }
    ]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F36F21"
};

export default function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props;
  return (
    <html lang="en">
      <head>
        <link rel="ard" href="/.well-known/ard.json" />
        {/* Use the system font stack to avoid a render-blocking third-party font stylesheet. */}
      </head>
      <body><PwaRegister /><PwaInstallPrompt /><PwaPushNotifications /><CookieConsentBanner /><RouteAwareWorkspaceUi /><AppLockGuard /><MarketplaceAnalyticsTracker /><MetaPixelTracker />{children}<SupportButton /><BackToTopButton /></body>
    </html>
  );
}
