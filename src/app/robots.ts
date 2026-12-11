import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "../lib/site-url";

const siteUrl = getPublicSiteUrl();

// Keep public discovery available to search and AI-search crawlers while
// excluding authenticated, administrative, order, and API surfaces.
const privatePaths = [
  "/api/",
  "/workspace",
  "/super-admin",
  "/admin",
  "/account",
  "/checkout",
  "/orders",
  "/direct-deals",
  "/seller/direct-deals",
  "/seller",
  "/seller/dashboard",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/seller/onboarding", "/seller-guide", "/seller-policies"],
        disallow: [
          "/api/",
          "/workspace",
          "/super-admin",
          "/admin",
          "/account",
          "/checkout",
          "/orders",
          "/direct-deals",
          "/seller/direct-deals",
          "/seller/dashboard",
        ],
      },
      // Search crawlers are distinct from model-training crawlers. Allow search
      // discovery while leaving training-crawler access opted out by default.
      {
        userAgent: "OAI-SearchBot",
        allow: ["/", "/seller/onboarding", "/seller-guide", "/seller-policies"],
        disallow: privatePaths,
      },
      {
        userAgent: "GPTBot",
        disallow: "/",
      },
      {
        userAgent: "Claude-SearchBot",
        allow: "/",
        disallow: privatePaths,
      },
      {
        userAgent: "ClaudeBot",
        disallow: "/",
      },
      {
        userAgent: "PerplexityBot",
        allow: "/",
        disallow: privatePaths,
      },
      {
        userAgent: "Googlebot",
        allow: "/",
        disallow: privatePaths,
      },
      {
        userAgent: "bingbot",
        allow: "/",
        disallow: privatePaths,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
