import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./footer-fixes.css";
import "./ad-strip.css";
import PwaRegister from "@/components/PwaRegister";
import SupportButton from "@/components/SupportButton";

export const metadata: Metadata = {
  title: {
    default: "Kejetia Market | Discover more. Shop with confidence.",
    template: "%s | Kejetia Market"
  },
  description: "Discover products from independent sellers, local stores and trusted brands on Kejetia Market.",
  applicationName: "Kejetia Market",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/icon.svg"],
    apple: [{ url: "/icon.svg", type: "image/svg+xml" }]
  },
  manifest: "/manifest.webmanifest",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "Kejetia Market",
    description: "Your marketplace. More choice, more discovery.",
    type: "website"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fbf8f2"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><PwaRegister />{children}<SupportButton /></body>
    </html>
  );
}
