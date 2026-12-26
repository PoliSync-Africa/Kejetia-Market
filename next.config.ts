import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const r2PublicImagePattern = (() => {
  const configuredUrl = process.env.R2_PUBLIC_URL;
  if (!configuredUrl) return null;
  try {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol !== "https:") return null;
    const basePath = parsed.pathname.replace(/\/+$/, "");
    return {
      protocol: "https" as const,
      hostname: parsed.hostname,
      ...(parsed.port ? { port: parsed.port } : {}),
      pathname: basePath + "/**",
    };
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Reduce client bundle cost for icon imports by compiling only the icons
  // referenced by application modules instead of pulling broad package entrypoints.
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  // R2_PUBLIC_URL is a public media URL, not a credential. Expose only this
  // public base URL so the image component can optimize approved R2 images.
  env: {
    NEXT_PUBLIC_R2_PUBLIC_URL: process.env.R2_PUBLIC_URL || "",
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      ...(r2PublicImagePattern ? [r2PublicImagePattern] : []),
    ],
  },
  // Ads are created from an ordinary buyer or vendor login, so the former
  // stand-alone business sign-up address now opens the ads page.
  async redirects() {
    return [{ source: "/advertiser/signup", destination: "/advertise", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Origin-Agent-Cluster", value: "?1" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          // Seller onboarding needs location access; camera and microphone remain disabled.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" }
        ]
      }
    ];
  }
};

// Keep Sentry source-map uploads opt-in through SENTRY_AUTH_TOKEN in the build
// environment. No tunnel route is configured, preserving origin verification.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  widenClientFileUpload: true,
});
