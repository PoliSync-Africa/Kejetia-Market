import type { NextConfig } from "next";

const configuredR2Url = process.env.R2_PUBLIC_URL;
let r2ImagePattern: { protocol: "https"; hostname: string; pathname: string } | undefined;
if (configuredR2Url) {
  try {
    const parsedR2Url = new URL(configuredR2Url);
    if (parsedR2Url.protocol === "https:") {
      r2ImagePattern = {
        protocol: "https",
        hostname: parsedR2Url.hostname,
        pathname: `${parsedR2Url.pathname.replace(/\/$/, "")}/**`
      };
    }
  } catch {
    // Invalid public storage URLs are not added to the image optimizer allowlist.
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_R2_PUBLIC_URL: configuredR2Url ?? "" },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
      ...(r2ImagePattern ? [r2ImagePattern] : [])
    ]
  },
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Origin-Agent-Cluster", value: "?1" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" }
        ]
      }
    ];
  }
};

export default nextConfig;
