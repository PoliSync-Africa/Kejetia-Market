import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./footer-fixes.css";
import "./ad-strip.css";
import PwaRegister from "@/components/PwaRegister";
import SupportButton from "@/components/SupportButton";

const officialLogo = "/assets/kejetia-market-logo.svg";
const officialIcon = "/icon.svg";
const officialFavicon = "/favicon.svg";

export const metadata: Metadata = {
  title: {
    default: "Kejetia Market Online Shopping Mall | Discover more. Shop with confidence.",
    template: "%s | Kejetia Market Online Shopping Mall"
  },
  description: "Discover products from independent sellers, local stores and trusted brands on Kejetia Market.",
  applicationName: "Kejetia Market Online Shopping Mall",
  icons: {
    icon: [{ url: officialFavicon, type: "image/svg+xml" }, { url: officialIcon, type: "image/svg+xml", sizes: "any" }],
    shortcut: [officialFavicon],
    apple: [{ url: officialIcon, type: "image/svg+xml" }]
  },
  manifest: "/manifest.webmanifest",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://kejetiaonlinemall.com"),
  openGraph: {
    title: "Kejetia Market Online Shopping Mall",
    description: "Kejetia Market Online Shopping Mall — shop products and discover retailers, wholesalers, suppliers and manufacturers.",
    type: "website",
    url: "https://kejetiaonlinemall.com",
    images: [{ url: officialLogo, alt: "Kejetia Market Online Shopping Mall official logo", width: 1200, height: 300 }]
  },
  twitter: {
    card: "summary_large_image",
    title: "Kejetia Market Online Shopping Mall",
    description: "Discover products from independent sellers, local stores and trusted brands.",
    images: [officialLogo]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ff6500"
};

export default function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props;
  return (
    <html lang="en">
      <body><PwaRegister />{children}<SupportButton /></body>
    </html>
  );
}
