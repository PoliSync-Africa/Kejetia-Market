import type { Metadata, Viewport } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import "./globals.css";
import "./footer-fixes.css";
import "./ad-strip.css";
import "./pro-storefront.css";
import "./platform-typography.css";
import "./seller-registration-responsive.css";
import "./kejetia-brand-lockup.css";
import PwaRegister from "@/components/PwaRegister";
import SupportButton from "@/components/SupportButton";
import VisitorSignInPrompt from "@/components/VisitorSignInPrompt";
import GlobalWorkspaceMenu from "@/components/GlobalWorkspaceMenu";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap", weight: ["400", "500", "600", "700"] });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap", weight: ["400", "500", "600", "700", "800"] });

// Middleware assigns a fresh CSP nonce to every HTML response. These shared
// Client Components appear on every route, so Next.js must render each route
// at request time to attach the matching nonce to its bootstrap scripts. Keep
// this config in the Server Component layout; config exports in client pages
// are ignored by Next.js.
export const dynamic = "force-dynamic";

// Brand files in /public are trimmed, centred and resized copies of the exact
// original artwork in /public/kejetia-market-original-logo.PNG. The original
// file is never edited, recoloured or redrawn.
const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://kejetiaonlinemall.com";
const shareImage = "/og-image.png";

export const metadata: Metadata = {
  title: {
    default: "Kejetia Market Online Shopping Mall | Discover more. Shop with confidence.",
    template: "%s | Kejetia Market Online Shopping Mall"
  },
  description: "Discover products from independent sellers, local stores and trusted brands on Kejetia Market Online Shopping Mall.",
  applicationName: "Kejetia Market Online Shopping Mall",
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
    apple: [{ url: "/kejetia-logo-square-512.png", sizes: "512x512", type: "image/png" }]
  },
  manifest: "/manifest.webmanifest",
  metadataBase: new URL(siteUrl),
  openGraph: {
    title: "Kejetia Market Online Shopping Mall",
    description: "Kejetia Market Online Shopping Mall — shop products and discover retailers, wholesalers, suppliers and manufacturers.",
    type: "website",
    url: siteUrl,
    siteName: "Kejetia Market Online Shopping Mall",
    images: [
      {
        url: shareImage,
        width: 1200,
        height: 630,
        alt: "Kejetia Market Online Shopping Mall official logo"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Kejetia Market Online Shopping Mall",
    description: "Discover products from independent sellers, local stores and trusted brands.",
    images: [
      {
        url: shareImage,
        width: 1200,
        height: 630,
        alt: "Kejetia Market Online Shopping Mall official logo"
      }
    ]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F07816"
};

export default function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props;
  return (
    <html lang="en" className={`${dmSans.variable} ${manrope.variable}`}>
      <body><PwaRegister /><GlobalWorkspaceMenu />{children}<SupportButton /><VisitorSignInPrompt /></body>
    </html>
  );
}
