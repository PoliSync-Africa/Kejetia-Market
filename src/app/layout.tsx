import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./workspace-menu-security.css";
import "./footer-fixes.css";
import "./ad-strip.css";
import "./pro-storefront.css";
import "./platform-typography.css";
import "./kejetia-brand-lockup.css";
import "./premium-interface-polish.css";
import "./platform-design-system.css";
import PwaRegister from "@/components/PwaRegister";
import PwaInstallPrompt from "@/components/PwaInstallPrompt";
import PwaPushNotifications from "@/components/PwaPushNotifications";
import SupportButton from "@/components/SupportButton";
import RouteAwareWorkspaceUi from "@/components/RouteAwareWorkspaceUi";
import AppLockGuard from "@/components/AppLockGuard";
import MarketplaceAnalyticsTracker from "@/components/MarketplaceAnalyticsTracker";
import { getPublicSiteUrl } from "@/lib/site-url";
import { headers } from "next/headers";
import { getDatabase } from "@/lib/mongodb";
import MaintenanceModeScreen from "@/components/MaintenanceModeScreen";

// Middleware assigns a fresh CSP nonce to every HTML response. These shared
// Client Components appear on every route, so Next.js must render each route
// at request time to attach the matching nonce to its bootstrap scripts. Keep
// this config in the Server Component layout; config exports in client pages
// are ignored by Next.js.
export const dynamic = "force-dynamic";

// Brand files in /public are trimmed, centred and resized copies of the exact
// original artwork in /public/kejetia-market-original-logo.PNG. The original
// file is never edited, recoloured or redrawn.
const siteUrl = getPublicSiteUrl();
const shareImage = "/og-image.png";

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
  themeColor: "#FF6A00"
};

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props;
  const requestHeaders = await headers();
  const pathname = requestHeaders.get("x-kejetia-pathname") || "";
  let maintenanceMode = false;
  if (!pathname.startsWith("/super-admin") && !pathname.startsWith("/admin")) {
    try {
      const settings = await (await getDatabase()).collection<{ maintenanceMode?: boolean }>("platform_settings").findOne(
        { _id: "marketplace" }, { projection: { maintenanceMode: 1 } }
      );
      maintenanceMode = settings?.maintenanceMode === true;
    } catch {
      // Fail open if the settings store is unavailable; maintenance mode must not
      // turn a database outage into a blanket site outage.
      maintenanceMode = false;
    }
  }
  return (
    <html lang="en">
      <head>
        <link rel="ard" href="/.well-known/ard.json" />
        {/* Use the system font stack to avoid a render-blocking third-party font stylesheet. */}
      </head>
      <body><PwaRegister /><PwaInstallPrompt /><PwaPushNotifications /><RouteAwareWorkspaceUi /><AppLockGuard /><MarketplaceAnalyticsTracker />{maintenanceMode ? <MaintenanceModeScreen /> : <>{children}<SupportButton /></>}</body>
    </html>
  );
}
